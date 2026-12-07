'use strict';

require('dotenv').config();

const { loadConfig, ConfigError } = require('./config/env');
const { createLogger } = require('./utils/logger');
const { ConnectionMonitor } = require('./db/connectionMonitor');
const { createMongooseConnector } = require('./db/mongooseConnector');
const { createApp } = require('./app');
const { installProcessHandlers } = require('./utils/processHandlers');

const logger = createLogger({ level: process.env.LOG_LEVEL || 'info' });

let config;
try {
  config = loadConfig(process.env);
} catch (err) {
  if (err instanceof ConfigError) {
    // A bad configuration is a deployment mistake: refuse to start and say what to fix.
    process.stderr.write(`${err.message}\n`);
    process.exit(1);
  }
  throw err;
}

const connector = createMongooseConnector({
  uri: config.db.uri,
  serverSelectionTimeoutMS: config.db.serverSelectionTimeoutMs,
  heartbeatFrequencyMS: config.db.heartbeatMs,
  logger,
});

const monitor = new ConnectionMonitor({
  connector,
  minDelayMs: config.db.minDelayMs,
  maxDelayMs: config.db.maxDelayMs,
  pingIntervalMs: config.db.pingIntervalMs,
  logger,
});

monitor.on('state', ({ state, previous }) => logger.info('Database state changed', { previous, state }));

const app = createApp({ config, monitor, logger });

// The HTTP server starts FIRST and does not wait for MongoDB. The database connects
// (or keeps retrying) in the background, so the API stays reachable during an outage.
const server = app.listen(config.port, () => {
  logger.info('NIYUKTHI API listening', {
    port: config.port,
    env: config.nodeEnv,
    allowedOrigins: config.clientOrigins,
  });
  monitor.start();
});

server.on('error', (err) => {
  logger.error('HTTP server error', { error: err });
  process.exit(1);
});

let shuttingDown = false;
async function shutdown(signal, exitCode = 0) {
  if (shuttingDown) return;
  shuttingDown = true;
  logger.info('Shutting down', { signal });
  const forced = setTimeout(() => process.exit(exitCode || 1), 10000);
  forced.unref();
  server.close(async () => {
    await monitor.stop();
    process.exit(exitCode);
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

// Failure policy (see src/utils/processHandlers.js): nothing is silently ignored.
// Unexpected unhandled rejections and uncaught exceptions shut the process down (exit code 1)
// so a supervisor restarts it cleanly; only late MongoDB-unreachable rejections are tolerated,
// and each of those is still logged.
installProcessHandlers({ logger, shutdown });
