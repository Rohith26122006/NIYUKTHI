import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canAttemptAuth,
  fromHealthError,
  fromHealthResponse,
  INITIAL_CONNECTIVITY,
  pollIntervalMs,
} from '../src/app/core/health-model';

const health = (database: Record<string, unknown>) => ({
  status: database['available'] ? 'ok' : 'degraded',
  service: 'niyukthi-api',
  timestamp: new Date().toISOString(),
  database,
});

test('available database -> online', () => {
  const c = fromHealthResponse(health({ state: 'connected', available: true }));
  assert.equal(c.kind, 'online');
  assert.equal(canAttemptAuth(c.kind), true);
});

test('database down with retry countdown -> database-down, with rounded-up seconds', () => {
  const c = fromHealthResponse(health({ state: 'disconnected', available: false, nextRetryInMs: 2400 }));
  assert.equal(c.kind, 'database-down');
  assert.equal(c.retryInSeconds, 3);
  assert.match(c.detail, /about 3 seconds/);
  assert.equal(canAttemptAuth(c.kind), false);
});

test('singular wording for 1 second; minimum of 1 second', () => {
  const c = fromHealthResponse(health({ state: 'disconnected', available: false, nextRetryInMs: 10 }));
  assert.equal(c.retryInSeconds, 1);
  assert.match(c.detail, /1 second\./);
});

test('database reconnecting (no countdown) -> database-down with honest wording', () => {
  const c = fromHealthResponse(health({ state: 'connecting', available: false, nextRetryInMs: null }));
  assert.equal(c.kind, 'database-down');
  assert.equal(c.retryInSeconds, null);
  assert.match(c.detail, /trying to reconnect/);
});

test('malformed or foreign responses are never treated as healthy', () => {
  for (const body of [null, undefined, 'ok', 42, [], {}, { status: 'ok' }, { service: 'other', database: { available: true } },
    { service: 'niyukthi-api' }, { service: 'niyukthi-api', database: { available: 'yes' } },
    { service: 'niyukthi-api', database: null }]) {
    const c = fromHealthResponse(body);
    assert.equal(c.kind, 'server-down', JSON.stringify(body));
    assert.equal(canAttemptAuth(c.kind), false);
  }
});

test('request failures -> server-down', () => {
  assert.equal(fromHealthError(0).kind, 'server-down');
  assert.match(fromHealthError(0).detail, /connection/i);
  assert.match(fromHealthError(502).detail, /HTTP 502/);
  assert.match(fromHealthError(429).detail, /Too many/);
});

test('initial state does not block the form but is not claimed healthy', () => {
  assert.equal(INITIAL_CONNECTIVITY.kind, 'checking');
  assert.equal(canAttemptAuth('checking'), true);
});

test('polling is faster while degraded', () => {
  assert.ok(pollIntervalMs('database-down') < pollIntervalMs('online'));
  assert.equal(pollIntervalMs('server-down'), 5000);
});
