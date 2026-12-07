'use strict';

/**
 * Sends the standard "database unavailable" response (HTTP 503 + Retry-After).
 * Shared by requireDb and the error handler so the shape is identical everywhere.
 */
function sendDatabaseUnavailable(res, monitor) {
  const { nextRetryInMs } = monitor.getStatus();
  const retryAfterSeconds = Math.max(1, Math.ceil((nextRetryInMs ?? 5000) / 1000));
  res.set('Retry-After', String(retryAfterSeconds));
  res.set('Cache-Control', 'no-store');
  return res.status(503).json({
    success: false,
    code: 'DATABASE_UNAVAILABLE',
    message: 'The database is currently unavailable. Please try again shortly.',
    retryAfterSeconds,
  });
}

/**
 * Guard for every route that touches MongoDB. It never lets such a request proceed
 * (and never fabricates a result) while the database is not connected.
 */
function requireDb(monitor) {
  return (req, res, next) => {
    if (monitor.isAvailable()) return next();
    return sendDatabaseUnavailable(res, monitor);
  };
}

module.exports = { requireDb, sendDatabaseUnavailable };
