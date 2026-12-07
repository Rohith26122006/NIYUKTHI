'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { ConnectionMonitor } = require('../../src/db/connectionMonitor');
const { FakeScheduler, FakeConnector, flush } = require('../helpers/fakes');

function build({ up = false, pingIntervalMs = 10000 } = {}) {
  const scheduler = new FakeScheduler();
  const connector = new FakeConnector({ up });
  const monitor = new ConnectionMonitor({
    connector,
    minDelayMs: 1000,
    maxDelayMs: 30000,
    pingIntervalMs,
    scheduler,
    now: () => scheduler.now(),
    random: () => 0.5, // delay = 75% of the ceiling: 750, 1500, 3000, ...
  });
  const states = [];
  monitor.on('state', ({ state }) => states.push(state));
  return { scheduler, connector, monitor, states };
}

test('SCENARIO 1: initial connection failure -> app keeps running, retries with growing delay, then recovers', async () => {
  const { scheduler, connector, monitor, states } = build({ up: false });

  monitor.start();
  await flush();

  let s = monitor.getStatus();
  assert.equal(s.state, 'disconnected');
  assert.equal(s.available, false);
  assert.equal(s.everConnected, false);
  assert.equal(s.consecutiveFailures, 1);
  assert.equal(s.lastErrorCode, 'DB_CONNECTION_REFUSED');
  assert.equal(s.nextRetryInMs, 750);
  assert.equal(connector.connectCalls, 1);

  // Not retried too early
  await scheduler.advance(749);
  assert.equal(connector.connectCalls, 1);
  await scheduler.advance(1);
  assert.equal(connector.connectCalls, 2);

  // Second failure: delay doubled
  s = monitor.getStatus();
  assert.equal(s.consecutiveFailures, 2);
  assert.equal(s.nextRetryInMs, 1500);

  // Third failure: doubled again
  await scheduler.advance(1500);
  assert.equal(monitor.getStatus().consecutiveFailures, 3);
  assert.equal(monitor.getStatus().nextRetryInMs, 3000);

  // Database comes up; the next scheduled retry connects
  connector.up = true;
  await scheduler.advance(3000);
  s = monitor.getStatus();
  assert.equal(s.state, 'connected');
  assert.equal(s.available, true);
  assert.equal(s.everConnected, true);
  assert.equal(s.consecutiveFailures, 0);
  assert.equal(s.lastErrorCode, null);
  assert.equal(s.nextRetryInMs, null);
  assert.ok(s.lastConnectedAt);

  assert.deepEqual(states, [
    'connecting', 'disconnected', 'connecting', 'disconnected',
    'connecting', 'disconnected', 'connecting', 'connected',
  ]);
  await monitor.stop();
});

test('SCENARIO 2: disconnect AFTER a successful start -> unavailable immediately, reconnects automatically', async () => {
  const { scheduler, connector, monitor, states } = build({ up: true });

  monitor.start();
  await flush();
  assert.equal(monitor.getStatus().state, 'connected');

  connector.dropConnection();
  // State flips synchronously with the loss event: no window where we claim to be connected
  assert.equal(monitor.isAvailable(), false);
  assert.equal(monitor.getStatus().state, 'disconnected');
  assert.equal(monitor.getStatus().lastErrorCode, 'DB_CONNECTION_LOST');
  await flush();
  assert.equal(connector.closeCalls, 1, 'old connection released');
  assert.equal(scheduler.pending, 1, 'exactly one retry timer (the ping timer was cancelled)');

  // Still down: retries fail and back off
  await scheduler.advance(750);
  assert.equal(monitor.getStatus().state, 'disconnected');
  assert.equal(monitor.getStatus().consecutiveFailures, 1);

  // Database returns
  connector.up = true;
  await scheduler.advance(1500);
  const s = monitor.getStatus();
  assert.equal(s.state, 'connected');
  assert.equal(s.consecutiveFailures, 0);
  assert.equal(s.lastErrorCode, null);

  assert.deepEqual(states, [
    'connecting', 'connected',          // startup
    'disconnected',                      // outage
    'connecting', 'disconnected',        // failed retry
    'connecting', 'connected',           // recovery
  ]);
  await monitor.stop();
});

test('an outage can happen, recover and happen again (repeatable)', async () => {
  const { scheduler, connector, monitor } = build({ up: true });
  monitor.start();
  await flush();

  for (let round = 0; round < 3; round++) {
    connector.dropConnection();
    await flush();
    assert.equal(monitor.isAvailable(), false, `round ${round}: down`);
    connector.up = true;
    await scheduler.advance(750);
    assert.equal(monitor.isAvailable(), true, `round ${round}: recovered`);
  }
  await monitor.stop();
});

test('a silent failure is caught by the active ping', async () => {
  const { scheduler, connector, monitor } = build({ up: true, pingIntervalMs: 10000 });
  monitor.start();
  await flush();
  assert.equal(monitor.isAvailable(), true);

  await scheduler.advance(10000); // ping succeeds, stays connected
  assert.equal(monitor.isAvailable(), true);

  connector.pingFails = true; // server hangs: no 'lost' event, only ping failures
  await scheduler.advance(10000);
  assert.equal(monitor.isAvailable(), false);
  assert.equal(monitor.getStatus().lastErrorCode, 'DB_PING_FAILED');

  connector.pingFails = false;
  await scheduler.advance(750);
  assert.equal(monitor.isAvailable(), true);
  await monitor.stop();
});

test('duplicate / late loss events do not create duplicate retries', async () => {
  const { scheduler, connector, monitor } = build({ up: true });
  monitor.start();
  await flush();

  connector._lost('DB_CONNECTION_LOST');
  connector._lost('DB_CONNECTION_LOST');
  connector._lost('DB_CONNECTION_LOST');
  await flush();

  assert.equal(connector.closeCalls, 1);
  assert.equal(scheduler.pending, 1);
  await monitor.stop();
});

test('loss events while not connected are ignored (stale connection events)', async () => {
  const { scheduler, connector, monitor } = build({ up: false });
  monitor.start();
  await flush();
  const timersBefore = scheduler.pending;
  connector._lost('DB_CONNECTION_LOST');
  await flush();
  assert.equal(scheduler.pending, timersBefore);
  assert.equal(monitor.getStatus().lastErrorCode, 'DB_CONNECTION_REFUSED');
  await monitor.stop();
});

test('stop() cancels timers and a connect that finishes late cannot flip the state to connected', async () => {
  const { scheduler, connector, monitor } = build({ up: true });
  const gate = connector.holdConnect(); // connect() hangs until released
  monitor.start();
  await flush();
  assert.equal(monitor.getStatus().state, 'connecting');

  await monitor.stop();
  gate.release();
  await flush();

  assert.equal(monitor.getStatus().state, 'stopped');
  assert.equal(monitor.isAvailable(), false);
  assert.equal(scheduler.pending, 0);
});

test('stop() clears a pending retry timer', async () => {
  const { scheduler, monitor } = build({ up: false });
  monitor.start();
  await flush();
  assert.equal(scheduler.pending, 1);
  await monitor.stop();
  assert.equal(scheduler.pending, 0);
});

test('status never exposes raw driver messages, hostnames or addresses', async () => {
  const { monitor } = build({ up: false });
  monitor.start();
  await flush();
  const json = JSON.stringify(monitor.getStatus());
  assert.ok(!json.includes('ECONNREFUSED'));
  assert.ok(!json.includes('127.0.0.1'));
  assert.ok(!json.includes('secret-host'));
  assert.match(json, /DB_CONNECTION_REFUSED/);
  await monitor.stop();
});

test('start() is idempotent', async () => {
  const { connector, monitor } = build({ up: true });
  monitor.start();
  monitor.start();
  await flush();
  assert.equal(connector.connectCalls, 1);
  await monitor.stop();
});
