'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { loadConfig, ConfigError } = require('../../src/config/env');

const VALID = {
  NODE_ENV: 'development',
  MONGO_URI: 'mongodb://127.0.0.1:27017/niyukthi',
  CSRF_SECRET: 'a'.repeat(40),
};

const problemsOf = (env) => {
  try {
    loadConfig(env);
  } catch (err) {
    assert.ok(err instanceof ConfigError);
    return err.problems;
  }
  return [];
};

test('valid configuration loads with documented defaults', () => {
  const c = loadConfig(VALID);
  assert.equal(c.port, 5000);
  assert.deepEqual([...c.clientOrigins], ['http://localhost:4200']);
  assert.equal(c.cookieSecure, false);
  assert.equal(c.db.minDelayMs, 1000);
  assert.equal(c.db.maxDelayMs, 30000);
  assert.equal(c.csrf.cookieName, 'XSRF-TOKEN');
  assert.equal(c.csrf.headerName, 'X-XSRF-TOKEN');
});

test('config object is frozen', () => {
  const c = loadConfig(VALID);
  assert.throws(() => {
    c.port = 1;
  }, TypeError);
});

test('missing MONGO_URI and CSRF_SECRET are reported', () => {
  const p = problemsOf({ NODE_ENV: 'development' });
  assert.ok(p.includes('MONGO_URI is required'));
  assert.ok(p.includes('CSRF_SECRET is required'));
});

test('short or placeholder CSRF secret is rejected, and its value is never echoed', () => {
  const short = problemsOf({ ...VALID, CSRF_SECRET: 'shortsecret_zzz' });
  assert.ok(short.some((x) => x.includes('at least 32')));
  assert.ok(!short.join(' ').includes('shortsecret_zzz'));
  const placeholder = problemsOf({ ...VALID, CSRF_SECRET: 'replace_this_with_a_long_random_secret_value' });
  assert.ok(placeholder.some((x) => x.includes('placeholder')));
});

test('MONGO_URI must be a mongodb URI; its value is never echoed', () => {
  const p = problemsOf({ ...VALID, MONGO_URI: 'http://user:pw-leak-123@host/db' });
  assert.ok(p.some((x) => x.includes('mongodb://')));
  assert.ok(!p.join(' ').includes('pw-leak-123'));
});

test('bad numeric settings are reported', () => {
  assert.ok(problemsOf({ ...VALID, PORT: '99999' }).some((x) => x.startsWith('PORT')));
  assert.ok(problemsOf({ ...VALID, PORT: 'abc' }).some((x) => x.startsWith('PORT')));
  assert.ok(problemsOf({ ...VALID, DB_RECONNECT_MIN_MS: '5000', DB_RECONNECT_MAX_MS: '1000' }).some((x) => x.includes('DB_RECONNECT_MAX_MS')));
});

test('CLIENT_URL: multiple origins accepted; paths and junk rejected', () => {
  const ok = loadConfig({ ...VALID, CLIENT_URL: 'http://localhost:4200, https://app.example.com/' });
  assert.deepEqual([...ok.clientOrigins], ['http://localhost:4200', 'https://app.example.com']);
  assert.ok(problemsOf({ ...VALID, CLIENT_URL: 'http://localhost:4200/app' }).length > 0);
  assert.ok(problemsOf({ ...VALID, CLIENT_URL: 'not a url' }).length > 0);
  assert.ok(problemsOf({ ...VALID, CLIENT_URL: 'ftp://example.com' }).length > 0);
});

test('production enforces https origins and Secure cookies', () => {
  const prodOk = loadConfig({ ...VALID, NODE_ENV: 'production', CLIENT_URL: 'https://niyukthi.example.com' });
  assert.equal(prodOk.cookieSecure, true);
  assert.equal(prodOk.isProduction, true);
  assert.ok(problemsOf({ ...VALID, NODE_ENV: 'production', CLIENT_URL: 'http://niyukthi.example.com' }).some((x) => x.includes('https')));
  assert.ok(problemsOf({ ...VALID, NODE_ENV: 'production', CLIENT_URL: 'https://niyukthi.example.com', COOKIE_SECURE: 'false' }).some((x) => x.includes('COOKIE_SECURE')));
});

test('unknown NODE_ENV is rejected', () => {
  assert.ok(problemsOf({ ...VALID, NODE_ENV: 'staging' }).some((x) => x.startsWith('NODE_ENV')));
});
