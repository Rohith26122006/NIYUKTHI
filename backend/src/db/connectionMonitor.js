'use strict';

const { EventEmitter } = require('node:events');
const { computeDelay } = require('./backoff');
const { classifyDbError, DB_ERROR_CODES } = require('./errorCodes');

const STATES = Object.freeze({
  CONNECTING: 'connecting',
  CONNECTED: 'connected',
  DISCONNECTED: 'disconnected',
  STOPPED: 'stopped',
});

const realScheduler = {
  setTimeout: (fn, ms) => setTimeout(fn, ms),
  clearTimeout: (handle) => clearTimeout(handle),
};

const silentLogger = { debug() {}, info() {}, warn() {}, error() {} };

/**
 * Owns the database connection lifecycle.
 *
 * The monitor does NOT know about Mongoose. It drives a "connector" with this contract:
 *   connect(): Promise<void>      resolves only when the database is really usable
 *   close():   Promise<void>      releases the connection (must be safe to call any time)
 *   ping():    Promise<void>      rejects if the database is not responding (optional)
 *   onLost(cb)                    calls cb(reasonCode) when a healthy connection drops
 *
 * Guarantees:
 *   - start() never throws and never blocks: the HTTP server can already be serving.
 *   - A failed first attempt and a later outage are handled by the same retry loop.
 *   - Retries use exponential backoff with jitter; at most ONE retry timer exists.
 *   - "connected" is only ever reported after connect() actually resolved.
 *   - Events that belong to an old, closed connection are ignored.
 */
class ConnectionMonitor extends EventEmitter {
  constructor({
    connector,
    minDelayMs = 1000,
    maxDelayMs = 30000,
    pingIntervalMs = 10000,
    scheduler = realScheduler,
    now = () => Date.now(),
    random = Math.random,
    logger = silentLogger,
  }) {
    super();
    this._connector = connector;
    this._minDelayMs = minDelayMs;
    this._maxDelayMs = maxDelayMs;
    this._pingIntervalMs = pingIntervalMs;
    this._scheduler = scheduler;
    this._now = now;
    this._random = random;
    this._logger = logger;

    this._state = STATES.DISCONNECTED;
    this._started = false;
    this._stopped = false;
    this._everConnected = false;
    this._consecutiveFailures = 0;
    this._lastErrorCode = null;
    this._lastConnectedAt = null;
    this._lastStateChangeAt = now();
    this._nextRetryAt = null;
    this._retryTimer = null;
    this._pingTimer = null;
    this._pingEpoch = 0;
  }

  /** Begin connecting in the background. Safe to call once; later calls are ignored. */
  start() {
    if (this._started) return;
    this._started = true;
    this._connector.onLost((reason) => this._handleLost(reason));
    this._attempt().catch((err) =>
      this._logger.error('Unexpected error in connection attempt', { error: err })
    );
  }

  isAvailable() {
    return this._state === STATES.CONNECTED;
  }

  /** Safe-to-expose snapshot: codes and timings only, never raw driver messages. */
  getStatus() {
    return {
      state: this._state,
      available: this.isAvailable(),
      everConnected: this._everConnected,
      consecutiveFailures: this._consecutiveFailures,
      lastErrorCode: this._lastErrorCode,
      lastConnectedAt: this._lastConnectedAt ? new Date(this._lastConnectedAt).toISOString() : null,
      lastStateChangeAt: new Date(this._lastStateChangeAt).toISOString(),
      nextRetryInMs:
        this._nextRetryAt === null ? null : Math.max(0, this._nextRetryAt - this._now()),
    };
  }

  async stop() {
    if (this._stopped) return;
    this._stopped = true;
    this._clearRetryTimer();
    this._stopPing();
    this._setState(STATES.STOPPED);
    await this._safeClose();
  }

  // ------------------------------------------------------------------ internals

  async _attempt() {
    if (this._stopped) return;
    this._setState(STATES.CONNECTING);

    try {
      await this._connector.connect();
    } catch (err) {
      if (this._stopped) return;
      this._lastErrorCode = classifyDbError(err);
      this._consecutiveFailures += 1;
      this._logger.warn('MongoDB connection attempt failed', {
        code: this._lastErrorCode,
        consecutiveFailures: this._consecutiveFailures,
        reason: err && err.message,
      });
      await this._safeClose();
      if (this._stopped) return;
      this._setState(STATES.DISCONNECTED);
      this._scheduleRetry();
      return;
    }

    if (this._stopped) {
      await this._safeClose();
      return;
    }

    const wasRecovery = this._everConnected;
    this._everConnected = true;
    this._consecutiveFailures = 0;
    this._lastErrorCode = null;
    this._lastConnectedAt = this._now();
    this._setState(STATES.CONNECTED);
    this._logger.info(wasRecovery ? 'MongoDB connection recovered' : 'MongoDB connected');
    this._schedulePing();
  }

  _handleLost(reason) {
    // Ignore anything that is not a drop of a currently healthy connection
    // (late events from a connection we already closed, duplicate events, shutdown).
    if (this._stopped || this._state !== STATES.CONNECTED) return;

    this._stopPing();
    this._lastErrorCode = reason || DB_ERROR_CODES.LOST;
    this._consecutiveFailures = 0;
    this._setState(STATES.DISCONNECTED);
    this._logger.warn('MongoDB connection lost; will reconnect', { code: this._lastErrorCode });

    this._safeClose()
      .then(() => this._scheduleRetry())
      .catch((err) => this._logger.error('Error while scheduling reconnect', { error: err }));
  }

  _scheduleRetry() {
    if (this._stopped || this._retryTimer !== null) return;
    const delay = computeDelay({
      attempt: Math.max(this._consecutiveFailures - 1, 0),
      minMs: this._minDelayMs,
      maxMs: this._maxDelayMs,
      random: this._random,
    });
    this._nextRetryAt = this._now() + delay;
    this._logger.info('Next MongoDB connection attempt scheduled', { delayMs: delay });
    this._retryTimer = this._scheduler.setTimeout(() => {
      this._retryTimer = null;
      this._nextRetryAt = null;
      this._attempt().catch((err) =>
        this._logger.error('Unexpected error in connection attempt', { error: err })
      );
    }, delay);
  }

  _clearRetryTimer() {
    if (this._retryTimer !== null) {
      this._scheduler.clearTimeout(this._retryTimer);
      this._retryTimer = null;
    }
    this._nextRetryAt = null;
  }

  _schedulePing() {
    if (this._stopped || this._pingIntervalMs <= 0 || typeof this._connector.ping !== 'function') {
      return;
    }
    const epoch = this._pingEpoch;
    this._pingTimer = this._scheduler.setTimeout(async () => {
      this._pingTimer = null;
      if (epoch !== this._pingEpoch || this._state !== STATES.CONNECTED) return;
      try {
        await this._connector.ping();
      } catch (err) {
        if (epoch === this._pingEpoch && this._state === STATES.CONNECTED && !this._stopped) {
          this._logger.warn('MongoDB ping failed', { reason: err && err.message });
          this._handleLost(DB_ERROR_CODES.PING_FAILED);
        }
        return;
      }
      if (epoch === this._pingEpoch) this._schedulePing();
    }, this._pingIntervalMs);
  }

  _stopPing() {
    this._pingEpoch += 1;
    if (this._pingTimer !== null) {
      this._scheduler.clearTimeout(this._pingTimer);
      this._pingTimer = null;
    }
  }

  async _safeClose() {
    try {
      await this._connector.close();
    } catch (err) {
      this._logger.warn('Error while closing MongoDB connection', { reason: err && err.message });
    }
  }

  _setState(next) {
    if (this._state === next) return;
    const previous = this._state;
    this._state = next;
    this._lastStateChangeAt = this._now();
    this.emit('state', { state: next, previous });
  }
}

module.exports = { ConnectionMonitor, STATES };
