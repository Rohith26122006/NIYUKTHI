'use strict';

const { isDbConnectivityError } = require('../db/errorCodes');

/**
 * Process-level failure policy. Nothing here ever swallows an error silently.
 *
 *  uncaughtException            -> log at error level, shut down (exit code 1).
 *  unhandledRejection (bug)     -> log at error level, shut down (exit code 1). A rejection nobody
 *                                  handled is a programming error; continuing would run in an unknown
 *                                  state. Run under a supervisor (systemd, Docker, PM2, Render...) that
 *                                  restarts the process.
 *  unhandledRejection (db down) -> the ONE tolerated case: a late rejection caused by MongoDB being
 *                                  unreachable during an outage. Each occurrence is still logged
 *                                  (warn). More than `maxTolerated` within `windowMs` is treated as
 *                                  abnormal and escalates to a shutdown.
 *  process warnings             -> logged at warn level.
 */

function toError(reason) {
  if (reason instanceof Error) return reason;
  let text;
  try {
    text = typeof reason === 'string' ? reason : JSON.stringify(reason);
  } catch {
    text = String(reason);
  }
  return new Error(`Non-Error rejection: ${text}`);
}

function createRejectionHandler({
  logger,
  shutdown,
  tolerate = isDbConnectivityError,
  windowMs = 60000,
  maxTolerated = 20,
  now = () => Date.now(),
}) {
  let tolerated = [];

  return function onUnhandledRejection(reason) {
    const error = toError(reason);

    if (tolerate(error)) {
      const t = now();
      tolerated = tolerated.filter((x) => t - x < windowMs);
      tolerated.push(t);
      if (tolerated.length > maxTolerated) {
        logger.error('Too many database-related unhandled rejections; shutting down', {
          error,
          countInWindow: tolerated.length,
        });
        shutdown('unhandledRejection', 1);
        return;
      }
      logger.warn('Unhandled rejection caused by database unavailability (tolerated)', { error });
      return;
    }

    logger.error('Unhandled promise rejection (a bug). Shutting down so a supervisor can restart cleanly', {
      error,
    });
    shutdown('unhandledRejection', 1);
  };
}

function installProcessHandlers({ logger, shutdown, proc = process, ...options }) {
  const onUnhandledRejection = createRejectionHandler({ logger, shutdown, ...options });
  const onUncaughtException = (err) => {
    logger.error('Uncaught exception. Shutting down', { error: toError(err) });
    shutdown('uncaughtException', 1);
  };
  const onWarning = (warning) => logger.warn('Node process warning', { error: warning });

  proc.on('unhandledRejection', onUnhandledRejection);
  proc.on('uncaughtException', onUncaughtException);
  proc.on('warning', onWarning);
  return { onUnhandledRejection, onUncaughtException, onWarning };
}

module.exports = { createRejectionHandler, installProcessHandlers, toError };
