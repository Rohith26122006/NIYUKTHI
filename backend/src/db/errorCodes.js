'use strict';

/**
 * Database errors are reduced to short, stable codes before they are exposed
 * (health endpoint, API responses). Raw driver messages can contain hostnames,
 * addresses or other infrastructure detail and are only ever written to server logs.
 */
const DB_ERROR_CODES = Object.freeze({
  AUTH_FAILED: 'DB_AUTH_FAILED',
  DNS: 'DB_DNS_ERROR',
  REFUSED: 'DB_CONNECTION_REFUSED',
  SELECTION_TIMEOUT: 'DB_SERVER_SELECTION_TIMEOUT',
  NETWORK: 'DB_NETWORK_ERROR',
  LOST: 'DB_CONNECTION_LOST',
  PING_FAILED: 'DB_PING_FAILED',
  UNKNOWN: 'DB_UNKNOWN_ERROR',
});

function classifyDbError(err) {
  if (!err) return DB_ERROR_CODES.UNKNOWN;
  const name = String(err.name || '');
  const msg = String(err.message || '');
  const code = err.code;

  if (code === 18 || /authentication failed|AuthenticationFailed/i.test(msg)) {
    return DB_ERROR_CODES.AUTH_FAILED;
  }
  if (code === 'ENOTFOUND' || /ENOTFOUND|querySrv/i.test(msg)) return DB_ERROR_CODES.DNS;
  if (code === 'ECONNREFUSED' || /ECONNREFUSED/.test(msg)) return DB_ERROR_CODES.REFUSED;
  if (/ServerSelection/.test(name)) return DB_ERROR_CODES.SELECTION_TIMEOUT;
  if (/Network|Topology|NotConnected/.test(name)) return DB_ERROR_CODES.NETWORK;
  return DB_ERROR_CODES.UNKNOWN;
}

const CONNECTIVITY_ERROR_NAMES = new Set([
  'MongoNetworkError',
  'MongoNetworkTimeoutError',
  'MongoServerSelectionError',
  'MongooseServerSelectionError',
  'MongoNotConnectedError',
  'MongoTopologyClosedError',
]);

/**
 * True when an error thrown during a request means "the database is not reachable"
 * (as opposed to a bug or a validation problem). Such errors become HTTP 503.
 */
function isDbConnectivityError(err) {
  if (!err) return false;
  if (CONNECTIVITY_ERROR_NAMES.has(err.name)) return true;
  const msg = String(err.message || '');
  return /buffering timed out|Client must be connected|ECONNREFUSED|topology was destroyed/i.test(msg);
}

module.exports = { DB_ERROR_CODES, classifyDbError, isDbConnectivityError };
