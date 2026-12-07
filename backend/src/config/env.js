'use strict';

/**
 * Validates environment configuration once, at startup.
 * A configuration problem is a deployment mistake, so the process refuses to start
 * (unlike a database outage, which the process must survive).
 * Error messages name the variable but never echo its value.
 */

class ConfigError extends Error {
  constructor(problems) {
    super(`Invalid configuration:\n - ${problems.join('\n - ')}`);
    this.name = 'ConfigError';
    this.problems = problems;
  }
}

const MONGO_URI_RE = /^mongodb(\+srv)?:\/\/\S+$/i;

function loadConfig(env = process.env) {
  const problems = [];

  const read = (key) =>
    env[key] === undefined || env[key] === null ? '' : String(env[key]).trim();

  const readInt = (key, fallback, min, max) => {
    const raw = read(key);
    if (raw === '') return fallback;
    const n = Number(raw);
    if (!Number.isInteger(n) || n < min || n > max) {
      problems.push(`${key} must be an integer between ${min} and ${max}`);
      return fallback;
    }
    return n;
  };

  const nodeEnv = read('NODE_ENV') || 'development';
  if (!['development', 'test', 'production'].includes(nodeEnv)) {
    problems.push('NODE_ENV must be development, test or production');
  }
  const isProduction = nodeEnv === 'production';

  const port = readInt('PORT', 5000, 1, 65535);
  const trustProxy = readInt('TRUST_PROXY', 0, 0, 5);

  // ---- Allowed browser origins ----
  const rawOrigins = read('CLIENT_URL') || 'http://localhost:4200';
  const clientOrigins = [];
  for (const entry of rawOrigins.split(',').map((s) => s.trim()).filter(Boolean)) {
    let origin = null;
    try {
      const u = new URL(entry);
      if (
        (u.protocol === 'http:' || u.protocol === 'https:') &&
        u.origin === entry.replace(/\/+$/, '')
      ) {
        origin = u.origin;
      }
    } catch {
      /* handled below */
    }
    if (!origin) {
      problems.push(
        'CLIENT_URL must be a comma-separated list of origins such as http://localhost:4200 (scheme, host and optional port only)'
      );
      continue;
    }
    if (isProduction && !origin.startsWith('https://')) {
      problems.push('CLIENT_URL origins must use https in production');
    }
    clientOrigins.push(origin);
  }
  if (clientOrigins.length === 0) problems.push('CLIENT_URL must contain at least one origin');

  // ---- Cookies ----
  let cookieSecure = isProduction;
  const cookieSecureRaw = read('COOKIE_SECURE').toLowerCase();
  if (cookieSecureRaw) {
    if (cookieSecureRaw === 'true') cookieSecure = true;
    else if (cookieSecureRaw === 'false') cookieSecure = false;
    else problems.push('COOKIE_SECURE must be "true" or "false"');
  }
  if (isProduction && !cookieSecure) problems.push('COOKIE_SECURE cannot be false in production');

  // ---- CSRF ----
  const csrfSecret = read('CSRF_SECRET');
  if (!csrfSecret) problems.push('CSRF_SECRET is required');
  else if (csrfSecret.length < 32) problems.push('CSRF_SECRET must be at least 32 characters');
  else if (/replace/i.test(csrfSecret)) problems.push('CSRF_SECRET must not be a placeholder value');

  // ---- Database ----
  const mongoUri = read('MONGO_URI');
  if (!mongoUri) problems.push('MONGO_URI is required');
  else if (!MONGO_URI_RE.test(mongoUri)) {
    problems.push('MONGO_URI must start with mongodb:// or mongodb+srv://');
  }

  const minDelayMs = readInt('DB_RECONNECT_MIN_MS', 1000, 100, 600000);
  const maxDelayMs = readInt('DB_RECONNECT_MAX_MS', 30000, 100, 3600000);
  if (maxDelayMs < minDelayMs) {
    problems.push('DB_RECONNECT_MAX_MS must be greater than or equal to DB_RECONNECT_MIN_MS');
  }
  const serverSelectionTimeoutMs = readInt('DB_SERVER_SELECTION_TIMEOUT_MS', 5000, 500, 60000);
  const heartbeatMs = readInt('DB_HEARTBEAT_MS', 5000, 500, 60000);
  const pingIntervalMs = readInt('DB_PING_INTERVAL_MS', 10000, 1000, 300000);

  if (problems.length > 0) throw new ConfigError([...new Set(problems)]);

  return Object.freeze({
    nodeEnv,
    isProduction,
    port,
    trustProxy,
    clientOrigins: Object.freeze(clientOrigins),
    cookieSecure,
    csrf: Object.freeze({
      secret: csrfSecret,
      cookieName: 'XSRF-TOKEN',
      headerName: 'X-XSRF-TOKEN',
    }),
    db: Object.freeze({
      uri: mongoUri,
      minDelayMs,
      maxDelayMs,
      serverSelectionTimeoutMs,
      heartbeatMs,
      pingIntervalMs,
    }),
  });
}

module.exports = { loadConfig, ConfigError };
