'use strict';

const flush = () => new Promise((resolve) => setImmediate(resolve));

/** Deterministic clock + timers: nothing runs until the test calls advance(). */
class FakeScheduler {
  constructor() {
    this.time = 0;
    this.nextId = 1;
    this.timers = new Map();
  }
  setTimeout(fn, ms) {
    const id = this.nextId++;
    this.timers.set(id, { fn, at: this.time + ms });
    return id;
  }
  clearTimeout(id) {
    this.timers.delete(id);
  }
  now() {
    return this.time;
  }
  get pending() {
    return this.timers.size;
  }
  async advance(ms) {
    const target = this.time + ms;
    for (;;) {
      let nextId = null;
      let next = null;
      for (const [id, t] of this.timers) {
        if (t.at <= target && (!next || t.at < next.at)) {
          next = t;
          nextId = id;
        }
      }
      if (!next) break;
      this.timers.delete(nextId);
      this.time = Math.max(this.time, next.at);
      next.fn();
      await flush();
    }
    this.time = target;
    await flush();
  }
}

/** A connector whose database can be switched on/off by the test. */
class FakeConnector {
  constructor({ up = false } = {}) {
    this.up = up;
    this.connected = false;
    this.pingFails = false;
    this.connectCalls = 0;
    this.closeCalls = 0;
    this.gate = null;
    this._lost = () => {};
  }
  onLost(cb) {
    this._lost = cb;
  }
  async connect() {
    this.connectCalls += 1;
    if (this.gate) await this.gate.promise;
    if (!this.up) {
      const err = new Error('connect ECONNREFUSED 127.0.0.1:27017 (secret-host.internal)');
      err.name = 'MongooseServerSelectionError';
      throw err;
    }
    this.connected = true;
  }
  async close() {
    this.closeCalls += 1;
    this.connected = false;
  }
  async ping() {
    if (!this.connected || this.pingFails) throw new Error('ping failed');
  }
  /** Simulates the server going away while the app is running. */
  dropConnection() {
    if (!this.connected) return;
    this.connected = false;
    this.up = false;
    this._lost('DB_CONNECTION_LOST');
  }
  holdConnect() {
    let release;
    const promise = new Promise((r) => (release = r));
    this.gate = { promise, release };
    return this.gate;
  }
}

function mockReq({ method = 'GET', headers = {}, cookies = {}, body, id = 'req-1' } = {}) {
  const lower = Object.fromEntries(Object.entries(headers).map(([k, v]) => [k.toLowerCase(), v]));
  return { method, headers: lower, cookies, body, id, get: (name) => lower[String(name).toLowerCase()] };
}

function mockRes() {
  return {
    statusCode: 200,
    headers: {},
    cookies: [],
    body: undefined,
    ended: false,
    headersSent: false,
    status(code) {
      this.statusCode = code;
      return this;
    },
    set(key, value) {
      this.headers[String(key).toLowerCase()] = value;
      return this;
    },
    json(body) {
      this.body = body;
      this.ended = true;
      return this;
    },
    cookie(name, value, options) {
      this.cookies.push({ name, value, options });
      return this;
    },
    end() {
      this.ended = true;
      return this;
    },
  };
}

const testConfig = (overrides = {}) => {
  const { loadConfig } = require('../../src/config/env');
  return loadConfig({
    NODE_ENV: 'test',
    MONGO_URI: 'mongodb://127.0.0.1:27017/niyukthi_test',
    CSRF_SECRET: 'unit-test-secret-unit-test-secret-1234',
    CLIENT_URL: 'http://localhost:4200',
    ...overrides,
  });
};

module.exports = { FakeScheduler, FakeConnector, mockReq, mockRes, flush, testConfig };
