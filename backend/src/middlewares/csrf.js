'use strict';

const { generateToken, isValidToken, safeEqual } = require('../security/csrfToken');
const { csrfCookieOptions } = require('../security/cookies');

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

function reject(res) {
  // One generic response for every failure reason, so it cannot be used as an oracle.
  return res.status(403).json({
    success: false,
    code: 'CSRF_INVALID',
    message: 'Security check failed. Reload the page and try again.',
  });
}

/** Rejects state-changing requests that lack a valid, matching CSRF cookie + header. */
function csrfProtection(config) {
  const { cookieName, headerName, secret } = config.csrf;
  return (req, res, next) => {
    if (SAFE_METHODS.has(req.method)) return next();

    const origin = req.get('origin');
    if (origin && !config.clientOrigins.includes(origin)) return reject(res);

    // Fetch Metadata (sent by all current browsers). A legitimate request from our own
    // Angular app is "same-origin". "same-site" (a sibling subdomain) and "cross-site"
    // are refused even when a valid token pair is presented. Clients that do not send the
    // header (curl, old browsers) still have to pass the token and Origin checks.
    const fetchSite = req.get('sec-fetch-site');
    if (fetchSite && fetchSite !== 'same-origin' && fetchSite !== 'none') return reject(res);

    const headerToken = req.get(headerName);
    const cookieToken = req.cookies ? req.cookies[cookieName] : undefined;
    if (!headerToken || !cookieToken) return reject(res);
    if (!safeEqual(headerToken, cookieToken)) return reject(res);
    if (!isValidToken(cookieToken, secret)) return reject(res);

    return next();
  };
}

/** GET /api/csrf-token : makes sure the browser holds a valid CSRF cookie. Needs no database. */
function csrfTokenHandler(config) {
  const { cookieName, secret } = config.csrf;
  return (req, res) => {
    const existing = req.cookies ? req.cookies[cookieName] : undefined;
    if (!isValidToken(existing, secret)) {
      res.cookie(cookieName, generateToken(secret), csrfCookieOptions(config));
    }
    res.set('Cache-Control', 'no-store');
    res.status(204).end();
  };
}

/**
 * Blocks any request that carries an Origin header from an origin we do not recognise.
 * Requests without Origin (same-origin GETs, curl, health probes) are allowed here;
 * state-changing ones still need the CSRF token.
 */
function originGuard(config) {
  return (req, res, next) => {
    const origin = req.get('origin');
    if (origin && !config.clientOrigins.includes(origin)) {
      return res.status(403).json({
        success: false,
        code: 'ORIGIN_NOT_ALLOWED',
        message: 'This origin is not allowed to use the API.',
      });
    }
    return next();
  };
}

module.exports = { csrfProtection, csrfTokenHandler, originGuard };
