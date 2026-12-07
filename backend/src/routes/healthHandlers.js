'use strict';

/**
 * Health handlers (framework-free so they can be unit tested without Express).
 *
 *  GET /api/health        always 200 while the API process is up. The body says whether the
 *                         database is available, so the Angular shell can show an honest status.
 *  GET /api/health/live   liveness probe: 200 while the process runs.
 *  GET /api/health/ready  readiness probe: 200 only when the database is connected, else 503.
 */
function buildHealthPayload({ monitor, startedAt, now = () => Date.now() }) {
  const database = monitor.getStatus();
  return {
    status: database.available ? 'ok' : 'degraded',
    service: 'niyukthi-api',
    timestamp: new Date(now()).toISOString(),
    uptimeSeconds: Math.floor((now() - startedAt) / 1000),
    database,
  };
}

function healthHandler(deps) {
  return (req, res) => {
    res.set('Cache-Control', 'no-store');
    res.status(200).json(buildHealthPayload(deps));
  };
}

function liveHandler() {
  return (req, res) => {
    res.set('Cache-Control', 'no-store');
    res.status(200).json({ status: 'alive' });
  };
}

function readyHandler(deps) {
  return (req, res) => {
    const payload = buildHealthPayload(deps);
    res.set('Cache-Control', 'no-store');
    res.status(payload.database.available ? 200 : 503).json({
      status: payload.database.available ? 'ready' : 'not-ready',
      database: payload.database,
    });
  };
}

module.exports = { buildHealthPayload, healthHandler, liveHandler, readyHandler };
