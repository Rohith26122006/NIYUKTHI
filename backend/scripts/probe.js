'use strict';

/**
 * Outage-drill probe. Run it in its own terminal while you stop/start MongoDB.
 * Works the same on Windows, macOS and Linux (no curl needed).
 *
 *   npm run probe
 *   npm run probe -- --url http://localhost:5000 --interval 1000 --all
 *
 * Every tick it: (1) calls GET /api/health, (2) calls GET /api/health/ready,
 * (3) makes a real login attempt the way the browser does (CSRF cookie + header + Origin).
 * It prints a line whenever anything CHANGES (or on every tick with --all), so each transition
 * (healthy -> outage -> recovered) shows up with a timestamp and the time since the last change.
 */
const http = require('node:http');
const https = require('node:https');

function arg(name, fallback) {
  const i = process.argv.indexOf(`--${name}`);
  return i > -1 && process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? process.argv[i + 1] : fallback;
}
const BASE = new URL(arg('url', 'http://localhost:5000'));
const ORIGIN = arg('origin', 'http://localhost:4200');
const INTERVAL = Number(arg('interval', '1000'));
const PRINT_ALL = process.argv.includes('--all');

function request(method, path, { headers = {}, body } = {}) {
  return new Promise((resolve, reject) => {
    const lib = BASE.protocol === 'https:' ? https : http;
    const payload = body === undefined ? undefined : JSON.stringify(body);
    const req = lib.request(
      {
        hostname: BASE.hostname,
        port: BASE.port || (BASE.protocol === 'https:' ? 443 : 80),
        path,
        method,
        timeout: 4000,
        headers: {
          ...headers,
          ...(payload ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(payload) } : {}),
        },
      },
      (res) => {
        let text = '';
        res.on('data', (c) => (text += c));
        res.on('end', () => {
          let json = null;
          try {
            json = text ? JSON.parse(text) : null;
          } catch {
            /* not JSON */
          }
          resolve({ status: res.statusCode, headers: res.headers, json, setCookie: res.headers['set-cookie'] || [] });
        });
      }
    );
    req.on('timeout', () => req.destroy(new Error('timeout')));
    req.on('error', reject);
    if (payload) req.write(payload);
    req.end();
  });
}

let csrfToken = null;
async function ensureCsrf() {
  if (csrfToken) return;
  const res = await request('GET', '/api/csrf-token', { headers: { Origin: ORIGIN } });
  const cookie = res.setCookie.find((c) => c.startsWith('XSRF-TOKEN='));
  if (res.status !== 204 || !cookie) throw new Error(`CSRF endpoint answered ${res.status}`);
  csrfToken = cookie.split(';')[0].split('=').slice(1).join('=');
}

async function tick() {
  const out = { api: 'up', health: null, ready: null, login: null };
  try {
    const h = await request('GET', '/api/health', { headers: { Origin: ORIGIN } });
    out.health = { status: h.status, body: h.json };
    const r = await request('GET', '/api/health/ready');
    out.ready = r.status;

    await ensureCsrf();
    const l = await request('POST', '/api/auth/login', {
      headers: { Cookie: `XSRF-TOKEN=${csrfToken}`, 'X-XSRF-TOKEN': csrfToken, Origin: ORIGIN },
      body: { email: 'probe@example.com', password: 'not-a-real-password' },
    });
    if (l.status === 403) csrfToken = null; // token rejected: fetch a fresh one next tick
    out.login = { status: l.status, code: l.json && l.json.code, retryAfter: l.headers['retry-after'] };
  } catch (err) {
    if (!out.health) out.api = `unreachable (${err.code || err.message})`;
    else out.login = { status: 'error', code: err.message };
  }
  return out;
}

function describe(o) {
  if (o.api !== 'up') return `API ${o.api}`;
  const db = (o.health.body && o.health.body.database) || {};
  const retry = db.nextRetryInMs != null ? `, next retry in ~${db.nextRetryInMs} ms` : '';
  const fails = db.consecutiveFailures ? `, failures=${db.consecutiveFailures}` : '';
  const code = db.lastErrorCode ? `, lastError=${db.lastErrorCode}` : '';
  const login = o.login
    ? `login=${o.login.status}${o.login.code ? ' ' + o.login.code : ''}${o.login.retryAfter ? ` (Retry-After ${o.login.retryAfter})` : ''}`
    : 'login=n/a';
  return (
    `API up | health=${o.health.status} ${o.health.body && o.health.body.status} | ` +
    `db=${db.state}${fails}${code}${retry} | ready=${o.ready} | ${login}`
  );
}

const signature = (o) =>
  o.api !== 'up'
    ? o.api
    : [o.health.status, o.health.body && o.health.body.status, o.health.body && o.health.body.database && o.health.body.database.state, o.ready, o.login && o.login.status, o.login && o.login.code].join('|');

(async () => {
  console.log(`Probing ${BASE.origin} every ${INTERVAL} ms (Origin ${ORIGIN}). Press Ctrl+C to stop.\n`);
  let last = null;
  let lastChangeAt = Date.now();
  for (;;) {
    const o = await tick();
    const sig = signature(o);
    const now = new Date();
    if (PRINT_ALL || sig !== last) {
      const since = last === null ? '' : `  (+${((Date.now() - lastChangeAt) / 1000).toFixed(1)}s since previous change)`;
      console.log(`${now.toTimeString().slice(0, 8)}  ${describe(o)}${sig !== last && last !== null ? since : ''}`);
      if (sig !== last) lastChangeAt = Date.now();
      last = sig;
    }
    await new Promise((r) => setTimeout(r, INTERVAL));
  }
})();
