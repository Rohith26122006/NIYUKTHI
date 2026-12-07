'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { requireDb } = require('../../src/middlewares/requireDb');
const { createErrorHandler, notFound } = require('../../src/middlewares/errorHandler');
const { buildHealthPayload, healthHandler, readyHandler } = require('../../src/routes/healthHandlers');
const { isDbConnectivityError, classifyDbError } = require('../../src/db/errorCodes');
const { createLogger } = require('../../src/utils/logger');
const { redactText } = require('../../src/utils/redact');
const { mockReq, mockRes } = require('../helpers/fakes');

const fakeMonitor = (status) => ({
  isAvailable: () => status.available,
  getStatus: () => status,
});
const DOWN = { state: 'disconnected', available: false, nextRetryInMs: 2400, consecutiveFailures: 2, lastErrorCode: 'DB_CONNECTION_REFUSED', everConnected: false, lastConnectedAt: null, lastStateChangeAt: 'x' };
const UP = { ...DOWN, state: 'connected', available: true, nextRetryInMs: null, lastErrorCode: null, consecutiveFailures: 0 };

// ---------------------------------------------------------------- requireDb
test('requireDb: database down -> 503 with Retry-After and honest body, handler never runs', () => {
  let nextCalled = false;
  const res = mockRes();
  requireDb(fakeMonitor(DOWN))(mockReq(), res, () => (nextCalled = true));
  assert.equal(nextCalled, false);
  assert.equal(res.statusCode, 503);
  assert.equal(res.headers['retry-after'], '3');
  assert.equal(res.headers['cache-control'], 'no-store');
  assert.equal(res.body.success, false);
  assert.equal(res.body.code, 'DATABASE_UNAVAILABLE');
  assert.equal(res.body.retryAfterSeconds, 3);
});

test('requireDb: database up -> passes through', () => {
  let nextCalled = false;
  const res = mockRes();
  requireDb(fakeMonitor(UP))(mockReq(), res, () => (nextCalled = true));
  assert.equal(nextCalled, true);
  assert.equal(res.ended, false);
});

test('requireDb: Retry-After falls back to 5s when no retry is scheduled', () => {
  const res = mockRes();
  requireDb(fakeMonitor({ ...DOWN, nextRetryInMs: null }))(mockReq(), res, () => {});
  assert.equal(res.headers['retry-after'], '5');
});

// ---------------------------------------------------------------- health
test('health: 200 + degraded + database detail while the database is down', () => {
  const res = mockRes();
  healthHandler({ monitor: fakeMonitor(DOWN), startedAt: Date.now() - 5000 })(mockReq(), res);
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.status, 'degraded');
  assert.equal(res.body.database.available, false);
  assert.equal(res.body.database.lastErrorCode, 'DB_CONNECTION_REFUSED');
  assert.equal(res.headers['cache-control'], 'no-store');
});

test('health: ok when the database is up', () => {
  const p = buildHealthPayload({ monitor: fakeMonitor(UP), startedAt: Date.now() });
  assert.equal(p.status, 'ok');
  assert.equal(p.database.state, 'connected');
});

test('readiness: 503 when down, 200 when up', () => {
  const down = mockRes();
  readyHandler({ monitor: fakeMonitor(DOWN), startedAt: 0 })(mockReq(), down);
  assert.equal(down.statusCode, 503);
  assert.equal(down.body.status, 'not-ready');
  const up = mockRes();
  readyHandler({ monitor: fakeMonitor(UP), startedAt: 0 })(mockReq(), up);
  assert.equal(up.statusCode, 200);
});

test('health payload exposes no secrets or connection details', () => {
  const json = JSON.stringify(buildHealthPayload({ monitor: fakeMonitor(DOWN), startedAt: 0 }));
  for (const forbidden of ['mongodb://', 'password', 'secret', 'stack']) {
    assert.ok(!json.toLowerCase().includes(forbidden), `contains ${forbidden}`);
  }
});

// ---------------------------------------------------------------- error handler
const silent = createLogger({ level: 'silent' });
const handler = createErrorHandler({ logger: silent, monitor: fakeMonitor(DOWN) });

test('error handler: connectivity error during a request -> 503, never a 500', () => {
  const err = new Error('Operation `users.find()` buffering timed out after 10000ms');
  const res = mockRes();
  handler(err, mockReq(), res, () => {});
  assert.equal(res.statusCode, 503);
  assert.equal(res.body.code, 'DATABASE_UNAVAILABLE');
});

test('error handler: unknown error -> generic 500 that leaks no message or stack', () => {
  const err = new Error('password for mongodb://admin:hunter2@host is wrong');
  const res = mockRes();
  handler(err, mockReq({ id: 'abc-123' }), res, () => {});
  assert.equal(res.statusCode, 500);
  assert.equal(res.body.code, 'INTERNAL_ERROR');
  assert.equal(res.body.requestId, 'abc-123');
  const json = JSON.stringify(res.body);
  assert.ok(!json.includes('hunter2'));
  assert.ok(!json.includes('stack'));
  assert.ok(!json.includes('mongodb://'));
});

test('error handler: malformed JSON -> 400, oversized body -> 413', () => {
  const a = mockRes();
  handler({ type: 'entity.parse.failed' }, mockReq(), a, () => {});
  assert.equal(a.statusCode, 400);
  const b = mockRes();
  handler({ type: 'entity.too.large' }, mockReq(), b, () => {});
  assert.equal(b.statusCode, 413);
});

test('notFound returns a JSON 404', () => {
  const res = mockRes();
  notFound(mockReq(), res);
  assert.equal(res.statusCode, 404);
  assert.equal(res.body.code, 'NOT_FOUND');
});

// ---------------------------------------------------------------- error classification
test('classifyDbError maps driver failures to stable codes', () => {
  const mk = (name, message, code) => Object.assign(new Error(message), { name, code });
  assert.equal(classifyDbError(mk('MongoServerError', 'bad auth : Authentication failed.', 18)), 'DB_AUTH_FAILED');
  assert.equal(classifyDbError(mk('MongooseServerSelectionError', 'getaddrinfo ENOTFOUND cluster.mongodb.net')), 'DB_DNS_ERROR');
  assert.equal(classifyDbError(mk('MongooseServerSelectionError', 'connect ECONNREFUSED 127.0.0.1:27017')), 'DB_CONNECTION_REFUSED');
  assert.equal(classifyDbError(mk('MongooseServerSelectionError', 'Server selection timed out after 5000 ms')), 'DB_SERVER_SELECTION_TIMEOUT');
  assert.equal(classifyDbError(mk('MongoNetworkError', 'socket closed')), 'DB_NETWORK_ERROR');
  assert.equal(classifyDbError(new Error('???')), 'DB_UNKNOWN_ERROR');
  assert.equal(classifyDbError(null), 'DB_UNKNOWN_ERROR');
});

test('isDbConnectivityError separates outages from ordinary bugs', () => {
  assert.equal(isDbConnectivityError(Object.assign(new Error('x'), { name: 'MongoNetworkError' })), true);
  assert.equal(isDbConnectivityError(new Error('Client must be connected before running operations')), true);
  assert.equal(isDbConnectivityError(new TypeError('x is not a function')), false);
  assert.equal(isDbConnectivityError(Object.assign(new Error('dup'), { name: 'MongoServerError', code: 11000 })), false);
  assert.equal(isDbConnectivityError(undefined), false);
});

// ---------------------------------------------------------------- logging / redaction
test('connection-string credentials are redacted from text and from log lines', () => {
  assert.equal(
    redactText('failed: mongodb+srv://admin:p%40ss@cluster0.x.mongodb.net/niyukthi'),
    'failed: mongodb+srv://***@cluster0.x.mongodb.net/niyukthi'
  );
  const lines = [];
  const logger = createLogger({ level: 'info', write: (l) => lines.push(l) });
  logger.error('boom mongodb://u:topsecret@h/db', { error: new Error('uri mongodb://u:topsecret@h/db') });
  assert.equal(lines.length, 1);
  assert.ok(!lines[0].includes('topsecret'));
});

test('logger honours the level threshold', () => {
  const lines = [];
  const logger = createLogger({ level: 'warn', write: (l) => lines.push(l) });
  logger.info('hidden');
  logger.warn('shown');
  assert.equal(lines.length, 1);
});
