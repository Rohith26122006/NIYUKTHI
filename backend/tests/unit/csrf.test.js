'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { generateToken, isValidToken } = require('../../src/security/csrfToken');
const { csrfProtection, csrfTokenHandler, originGuard } = require('../../src/middlewares/csrf');
const { csrfCookieOptions, authCookieOptions } = require('../../src/security/cookies');
const { mockReq, mockRes, testConfig } = require('../helpers/fakes');

const config = testConfig();
const SECRET = config.csrf.secret;

function run(mw, req) {
  const res = mockRes();
  let passed = false;
  mw(req, res, () => (passed = true));
  return { res, passed };
}

test('tokens are unique, signed and verifiable', () => {
  const a = generateToken(SECRET);
  const b = generateToken(SECRET);
  assert.notEqual(a, b);
  assert.equal(isValidToken(a, SECRET), true);
});

test('tampered, foreign-secret and malformed tokens are rejected', () => {
  const t = generateToken(SECRET);
  assert.equal(isValidToken(t + 'x', SECRET), false);
  assert.equal(isValidToken('x' + t, SECRET), false);
  assert.equal(isValidToken(t, 'another-secret-another-secret-12345'), false);
  for (const bad of ['', '.', 'abc', 'abc.', '.abc', undefined, null, 42, 'a'.repeat(500)]) {
    assert.equal(isValidToken(bad, SECRET), false, `token ${String(bad).slice(0, 10)}`);
  }
});

test('safe methods (GET/HEAD/OPTIONS) need no token', () => {
  for (const method of ['GET', 'HEAD', 'OPTIONS']) {
    assert.equal(run(csrfProtection(config), mockReq({ method })).passed, true, method);
  }
});

test('POST/PUT/PATCH/DELETE without a token are rejected with 403', () => {
  for (const method of ['POST', 'PUT', 'PATCH', 'DELETE']) {
    const { res, passed } = run(csrfProtection(config), mockReq({ method }));
    assert.equal(passed, false, method);
    assert.equal(res.statusCode, 403);
    assert.equal(res.body.code, 'CSRF_INVALID');
  }
});

test('POST with matching, validly signed cookie + header passes', () => {
  const t = generateToken(SECRET);
  const req = mockReq({ method: 'POST', headers: { 'X-XSRF-TOKEN': t, Origin: 'http://localhost:4200' }, cookies: { 'XSRF-TOKEN': t } });
  assert.equal(run(csrfProtection(config), req).passed, true);
});

test('POST passes when no Origin header is present but token pair is valid', () => {
  const t = generateToken(SECRET);
  const req = mockReq({ method: 'POST', headers: { 'X-XSRF-TOKEN': t }, cookies: { 'XSRF-TOKEN': t } });
  assert.equal(run(csrfProtection(config), req).passed, true);
});

test('header only, or cookie only, is rejected', () => {
  const t = generateToken(SECRET);
  assert.equal(run(csrfProtection(config), mockReq({ method: 'POST', headers: { 'X-XSRF-TOKEN': t } })).passed, false);
  assert.equal(run(csrfProtection(config), mockReq({ method: 'POST', cookies: { 'XSRF-TOKEN': t } })).passed, false);
});

test('mismatching cookie and header are rejected', () => {
  const req = mockReq({ method: 'POST', headers: { 'X-XSRF-TOKEN': generateToken(SECRET) }, cookies: { 'XSRF-TOKEN': generateToken(SECRET) } });
  assert.equal(run(csrfProtection(config), req).passed, false);
});

test('attacker-planted matching pair with a forged signature is rejected', () => {
  const forged = 'attackerchosennonce.notarealsignature';
  const req = mockReq({ method: 'POST', headers: { 'X-XSRF-TOKEN': forged }, cookies: { 'XSRF-TOKEN': forged } });
  assert.equal(run(csrfProtection(config), req).passed, false);
});

test('a valid token from a disallowed Origin is still rejected', () => {
  const t = generateToken(SECRET);
  const req = mockReq({ method: 'POST', headers: { 'X-XSRF-TOKEN': t, Origin: 'https://evil.example' }, cookies: { 'XSRF-TOKEN': t } });
  assert.equal(run(csrfProtection(config), req).passed, false);
});

test('Sec-Fetch-Site: cross-site and same-site are rejected even with a valid token pair', () => {
  const t = generateToken(SECRET);
  for (const site of ['cross-site', 'same-site', 'bogus']) {
    const req = mockReq({ method: 'POST', headers: { 'X-XSRF-TOKEN': t, 'Sec-Fetch-Site': site }, cookies: { 'XSRF-TOKEN': t } });
    assert.equal(run(csrfProtection(config), req).passed, false, site);
  }
});

test('Sec-Fetch-Site: same-origin and none are accepted', () => {
  const t = generateToken(SECRET);
  for (const site of ['same-origin', 'none']) {
    const req = mockReq({ method: 'POST', headers: { 'X-XSRF-TOKEN': t, 'Sec-Fetch-Site': site }, cookies: { 'XSRF-TOKEN': t } });
    assert.equal(run(csrfProtection(config), req).passed, true, site);
  }
});

test('the literal Origin "null" (sandboxed iframes, some redirects) is rejected', () => {
  const t = generateToken(SECRET);
  const req = mockReq({ method: 'POST', headers: { 'X-XSRF-TOKEN': t, Origin: 'null' }, cookies: { 'XSRF-TOKEN': t } });
  assert.equal(run(csrfProtection(config), req).passed, false);
  assert.equal(run(originGuard(config), mockReq({ headers: { Origin: 'null' } })).res.statusCode, 403);
});

test('origin comparison is exact: look-alike origins are rejected', () => {
  for (const o of ['http://localhost:4200.evil.example', 'http://localhost:42000', 'https://localhost:4200', 'http://LOCALHOST:4200x']) {
    assert.equal(run(originGuard(config), mockReq({ headers: { Origin: o } })).res.statusCode, 403, o);
  }
});

test('originGuard blocks unknown origins on any method and allows missing/known ones', () => {
  assert.equal(run(originGuard(config), mockReq({ headers: { Origin: 'https://evil.example' } })).res.statusCode, 403);
  assert.equal(run(originGuard(config), mockReq()).passed, true);
  assert.equal(run(originGuard(config), mockReq({ headers: { Origin: 'http://localhost:4200' } })).passed, true);
});

test('GET /api/csrf-token issues a cookie when missing, keeps a valid one, replaces an invalid one', () => {
  const handler = csrfTokenHandler(config);

  const fresh = mockRes();
  handler(mockReq(), fresh);
  assert.equal(fresh.statusCode, 204);
  assert.equal(fresh.cookies.length, 1);
  assert.equal(fresh.cookies[0].name, 'XSRF-TOKEN');
  assert.equal(isValidToken(fresh.cookies[0].value, SECRET), true);

  const keep = mockRes();
  handler(mockReq({ cookies: { 'XSRF-TOKEN': fresh.cookies[0].value } }), keep);
  assert.equal(keep.cookies.length, 0);

  const replace = mockRes();
  handler(mockReq({ cookies: { 'XSRF-TOKEN': 'garbage' } }), replace);
  assert.equal(replace.cookies.length, 1);
});

test('cookie policy: CSRF cookie is JS-readable but Strict; auth cookies are HttpOnly + Strict', () => {
  const dev = testConfig();
  assert.deepEqual(csrfCookieOptions(dev), { httpOnly: false, secure: false, sameSite: 'strict', path: '/' });

  const prod = testConfig({ NODE_ENV: 'production', CLIENT_URL: 'https://niyukthi.example.com' });
  assert.equal(csrfCookieOptions(prod).secure, true);
  const auth = authCookieOptions(prod, { maxAgeMs: 900000, path: '/api/auth' });
  assert.deepEqual(auth, { httpOnly: true, secure: true, sameSite: 'strict', path: '/api/auth', maxAge: 900000 });
});
