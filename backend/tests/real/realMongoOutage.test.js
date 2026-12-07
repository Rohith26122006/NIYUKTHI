'use strict';

/**
 * REAL-DATABASE outage drill, automated. Uses the real Mongoose connector and a real
 * mongod (started and stopped via mongodb-memory-server), with real timers.
 *
 *   npm install
 *   npm run test:real-mongo
 *
 * The first run downloads a mongod binary (needs internet; this can take a few minutes).
 * Takes roughly 20-60 seconds. It does not touch your Atlas or local MongoDB.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const net = require('node:net');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');

const { ConnectionMonitor } = require('../../src/db/connectionMonitor');
const { createMongooseConnector } = require('../../src/db/mongooseConnector');
const { createLogger } = require('../../src/utils/logger');

function freePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.listen(0, '127.0.0.1', () => {
      const { port } = srv.address();
      srv.close(() => resolve(port));
    });
    srv.on('error', reject);
  });
}

async function waitFor(predicate, description, timeoutMs = 45000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    if (predicate()) return Date.now() - started;
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error(`Timed out after ${timeoutMs}ms waiting for: ${description}`);
}

test('real MongoDB: initial failure -> start -> recovery -> stop (outage) -> restart -> recovery', async (t) => {
  const port = await freePort();
  const uri = `mongodb://127.0.0.1:${port}/niyukthi_outage_test`;
  const lines = [];
  const logger = createLogger({ level: 'info', write: (l) => lines.push(l) });

  const connector = createMongooseConnector({
    uri,
    serverSelectionTimeoutMS: 1000,
    heartbeatFrequencyMS: 1000,
    logger,
  });
  const monitor = new ConnectionMonitor({
    connector,
    minDelayMs: 200,
    maxDelayMs: 1500,
    pingIntervalMs: 1000,
    logger,
  });
  const states = [];
  monitor.on('state', ({ state }) => states.push(state));

  let server = null;
  t.after(async () => {
    await monitor.stop();
    if (server) await server.stop().catch(() => {});
    await mongoose.disconnect().catch(() => {});
  });

  // 1. INITIAL FAILURE: nothing is listening on the port
  monitor.start();
  await waitFor(() => monitor.getStatus().consecutiveFailures >= 2, 'two failed startup attempts');
  let s = monitor.getStatus();
  assert.equal(s.available, false);
  assert.equal(s.everConnected, false);
  assert.ok(s.lastErrorCode, 'an error code is recorded');
  assert.ok(!JSON.stringify(s).includes('127.0.0.1'), 'status leaks no address');
  console.log('  initial failure confirmed:', s.lastErrorCode, `(${s.consecutiveFailures} failures so far)`);

  // 2. RECOVERY FROM INITIAL FAILURE: start mongod on that port
  // portGeneration: false ensures mongodb-memory-server binds the exact configured port
  // rather than silently switching to a random port if restarted within its 10s port cache window.
  server = await MongoMemoryServer.create({ instance: { port, ip: '127.0.0.1', portGeneration: false } });
  assert.equal(new URL(server.getUri()).port, String(port), 'mongod bound expected port on start');
  let ms = await waitFor(() => monitor.isAvailable(), 'first successful connection');
  assert.equal(monitor.getStatus().everConnected, true);
  assert.equal(monitor.getStatus().consecutiveFailures, 0);
  console.log(`  connected ${ms} ms after mongod started`);

  // A real operation works while connected
  const pong = await mongoose.connection.db.admin().ping();
  assert.equal(pong.ok, 1);

  // 3. DISCONNECT AFTER SUCCESSFUL START: stop mongod
  await server.stop();
  server = null;
  ms = await waitFor(() => !monitor.isAvailable(), 'outage detection');
  console.log(`  outage detected ${ms} ms after mongod stopped (code ${monitor.getStatus().lastErrorCode})`);
  assert.equal(monitor.getStatus().available, false);

  // Operations fail fast instead of hanging (bufferCommands=false)
  const t0 = Date.now();
  await assert.rejects(() => mongoose.connection.db.admin().ping());
  assert.ok(Date.now() - t0 < 5000, 'failed quickly');

  // 4. RECOVERY AFTER OUTAGE: start mongod again on the same port
  server = await MongoMemoryServer.create({ instance: { port, ip: '127.0.0.1', portGeneration: false } });
  assert.equal(new URL(server.getUri()).port, String(port), 'mongod bound expected port on restart');
  ms = await waitFor(() => monitor.isAvailable(), 'reconnection after outage');
  console.log(`  recovered ${ms} ms after mongod restarted`);
  const pong2 = await mongoose.connection.db.admin().ping();
  assert.equal(pong2.ok, 1);

  // State history proves the order of events
  const firstConnected = states.indexOf('connected');
  assert.ok(firstConnected > 0);
  assert.ok(states.slice(0, firstConnected).includes('disconnected'), 'was disconnected before first connect');
  assert.ok(states.slice(firstConnected + 1).includes('disconnected'), 'went down after first connect');
  assert.equal(states[states.length - 1], 'connected');

  // No credentials or addresses ever hit the logs
  assert.ok(lines.every((l) => !/mongodb:\/\/[^*\s]+@/.test(l)));
});

test('real MongoDB regression: repeated outages with failed reconnect attempts recover on same port', async (t) => {
  const port = await freePort();
  const uri = `mongodb://127.0.0.1:${port}/niyukthi_outage_regression`;
  const lines = [];
  const logger = createLogger({ level: 'info', write: (l) => lines.push(l) });
  const isolatedMongoose = new mongoose.Mongoose();

  const connector = createMongooseConnector({
    uri,
    serverSelectionTimeoutMS: 500,
    heartbeatFrequencyMS: 500,
    logger,
    mongoose: isolatedMongoose,
  });
  const monitor = new ConnectionMonitor({
    connector,
    minDelayMs: 150,
    maxDelayMs: 600,
    pingIntervalMs: 500,
    logger,
  });

  let server = await MongoMemoryServer.create({
    instance: { port, ip: '127.0.0.1', portGeneration: false },
  });
  assert.equal(new URL(server.getUri()).port, String(port));

  t.after(async () => {
    await monitor.stop();
    if (server) await server.stop().catch(() => {});
    await isolatedMongoose.disconnect().catch(() => {});
  });

  monitor.start();
  await waitFor(() => monitor.isAvailable(), 'initial connect');
  assert.equal((await isolatedMongoose.connection.db.admin().ping()).ok, 1);

  for (let round = 1; round <= 2; round++) {
    // Stop the instance without cleanup, then force restarting on the exact same port.
    await server.stop({ doCleanup: false });
    await waitFor(() => !monitor.isAvailable(), `round ${round}: outage detection`);
    await waitFor(
      () => monitor.getStatus().consecutiveFailures >= 2,
      `round ${round}: failed reconnect attempts with backoff during outage`
    );

    await server.start(true);
    assert.equal(new URL(server.getUri()).port, String(port), `round ${round}: restarted on same port`);

    const ms = await waitFor(() => monitor.isAvailable(), `round ${round}: reconnection after outage`);
    console.log(`  regression round ${round}: recovered ${ms} ms after mongod restarted`);
    assert.equal(monitor.getStatus().consecutiveFailures, 0);
    assert.equal(monitor.getStatus().lastErrorCode, null);
    assert.equal((await isolatedMongoose.connection.db.admin().ping()).ok, 1);
  }

  assert.ok(lines.every((l) => !/mongodb:\/\/[^*\s]+@/.test(l)));
});
