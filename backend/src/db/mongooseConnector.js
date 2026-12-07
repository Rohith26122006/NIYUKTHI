'use strict';

const { DB_ERROR_CODES } = require('./errorCodes');

function withTimeout(promise, ms, message) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(message)), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

/**
 * Adapts Mongoose to the connector contract used by ConnectionMonitor.
 *
 * Global Mongoose settings applied here (they must be set before models are compiled):
 *   bufferCommands=false  an operation on a dead connection fails immediately instead of
 *                         silently waiting ~10 s, so API calls can return 503 promptly.
 *   sanitizeFilter=true   query filters are wrapped so user input cannot inject operators.
 *   strictQuery=true      unknown query fields are dropped.
 */
function createMongooseConnector({
  uri,
  serverSelectionTimeoutMS = 5000,
  heartbeatFrequencyMS = 5000,
  pingTimeoutMs = 3000,
  closeTimeoutMs = 5000,
  logger = { warn() {} },
  mongoose = require('mongoose'),
}) {
  mongoose.set('bufferCommands', false);
  mongoose.set('sanitizeFilter', true);
  mongoose.set('strictQuery', true);

  let lostHandler = () => {};
  let healthy = false; // true only between a successful connect() and a drop/close
  let closing = false; // true while WE are closing, so our own close is not reported as a loss

  const connection = mongoose.connection;

  connection.on('disconnected', () => {
    if (healthy && !closing) {
      healthy = false;
      lostHandler(DB_ERROR_CODES.LOST);
    }
  });

  // An 'error' event with no listener would crash the process; failures surface through
  // connect() rejections, the 'disconnected' event and ping() instead.
  connection.on('error', (err) => logger.warn('Mongoose connection error', { reason: err && err.message }));

  return {
    onLost(cb) {
      lostHandler = cb;
    },

    async connect() {
      closing = false;
      await mongoose.connect(uri, {
        serverSelectionTimeoutMS,
        heartbeatFrequencyMS,
        maxPoolSize: 10,
      });
      if (connection.readyState !== 1) throw new Error('Connection not ready after connect()');
      healthy = true;
    },

    async close() {
      healthy = false;
      closing = true;
      try {
        await withTimeout(mongoose.disconnect(), closeTimeoutMs, 'Timed out closing MongoDB connection');
      } finally {
        closing = false;
      }
    },

    async ping() {
      if (connection.readyState !== 1 || !connection.db) throw new Error('Connection is not open');
      await withTimeout(connection.db.admin().ping(), pingTimeoutMs, 'MongoDB ping timed out');
    },
  };
}

module.exports = { createMongooseConnector };
