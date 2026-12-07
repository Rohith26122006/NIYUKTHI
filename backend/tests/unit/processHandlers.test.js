'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { createRejectionHandler, installProcessHandlers, toError } = require('../../src/utils/processHandlers');
const { asyncHandler } = require('../../src/utils/asyncHandler');

function harness(options = {}) {
  const logs = [];
  const shutdowns = [];
  const logger = {
    debug() {},
    info: (m, meta) => logs.push(['info', m, meta]),
    warn: (m, meta) => logs.push(['warn', m, meta]),
    error: (m, meta) => logs.push(['error', m, meta]),
  };
  const shutdown = (signal, code) => shutdowns.push([signal, code]);
  return { logs, shutdowns, handler: createRejectionHandler({ logger, shutdown, ...options }), logger, shutdown };
}

const dbError = () => Object.assign(new Error('connect ECONNREFUSED'), { name: 'MongoNetworkError' });

test('unexpected unhandled rejection: logged at error level AND process shuts down (exit 1)', () => {
  const h = harness();
  h.handler(new TypeError('x is not a function'));
  assert.deepEqual(h.shutdowns, [['unhandledRejection', 1]]);
  assert.equal(h.logs.length, 1);
  assert.equal(h.logs[0][0], 'error');
});

test('non-Error rejections (strings, objects, undefined) are wrapped, logged and fatal', () => {
  for (const reason of ['boom', { a: 1 }, undefined, null, 42]) {
    const h = harness();
    h.handler(reason);
    assert.equal(h.shutdowns.length, 1, String(reason));
    assert.equal(h.logs[0][0], 'error');
  }
  assert.match(toError('boom').message, /boom/);
});

test('database-outage rejection is tolerated but NEVER silent: warn log, no shutdown', () => {
  const h = harness();
  h.handler(dbError());
  assert.equal(h.shutdowns.length, 0);
  assert.equal(h.logs.length, 1);
  assert.equal(h.logs[0][0], 'warn');
  assert.match(h.logs[0][1], /database unavailability/);
});

test('a flood of tolerated rejections escalates to shutdown', () => {
  let t = 0;
  const h = harness({ maxTolerated: 3, windowMs: 1000, now: () => t });
  for (let i = 0; i < 3; i++) h.handler(dbError());
  assert.equal(h.shutdowns.length, 0);
  h.handler(dbError());
  assert.deepEqual(h.shutdowns, [['unhandledRejection', 1]]);
  assert.equal(h.logs[h.logs.length - 1][0], 'error');
});

test('tolerated rejections spread over time do not escalate', () => {
  let t = 0;
  const h = harness({ maxTolerated: 2, windowMs: 1000, now: () => t });
  for (let i = 0; i < 10; i++) {
    t += 600;
    h.handler(dbError());
  }
  assert.equal(h.shutdowns.length, 0);
});

test('installProcessHandlers wires uncaughtException, unhandledRejection and warning', () => {
  const h = harness();
  const proc = new EventEmitter();
  installProcessHandlers({ logger: h.logger, shutdown: h.shutdown, proc });

  proc.emit('warning', Object.assign(new Error('careful'), { name: 'DeprecationWarning' }));
  assert.equal(h.logs.pop()[0], 'warn');
  assert.equal(h.shutdowns.length, 0);

  proc.emit('uncaughtException', new Error('crash'));
  assert.deepEqual(h.shutdowns.pop(), ['uncaughtException', 1]);

  proc.emit('unhandledRejection', new Error('bug'));
  assert.deepEqual(h.shutdowns.pop(), ['unhandledRejection', 1]);
  assert.ok(h.logs.every((l) => l[0] === 'error' || l[0] === 'warn'));
});

test('asyncHandler forwards async rejections AND sync throws to next(), so nothing becomes unhandled', async () => {
  const errors = [];
  const next = (e) => errors.push(e);

  asyncHandler(async () => {
    throw new Error('async failure');
  })({}, {}, next);
  asyncHandler(() => {
    throw new Error('sync failure');
  })({}, {}, next);
  await new Promise((r) => setImmediate(r));

  // Arrival order is not guaranteed (an async rejection takes more microtask ticks than a sync throw)
  assert.deepEqual(errors.map((e) => e.message).sort(), ['async failure', 'sync failure']);
});

test('asyncHandler passes through normal handlers untouched', async () => {
  let called = false;
  const next = () => assert.fail('next must not be called');
  asyncHandler(async (req, res) => {
    called = true;
    assert.equal(res.ok, true);
  })({}, { ok: true }, next);
  await new Promise((r) => setImmediate(r));
  assert.equal(called, true);
});
