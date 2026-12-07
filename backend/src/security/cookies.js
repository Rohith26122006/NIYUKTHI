'use strict';

/**
 * Central cookie policy, so every cookie the API sets follows the same rules.
 *
 * - Secure:   on in production (cookies are only sent over HTTPS).
 * - SameSite: Strict. The Angular app and the API must be served from the same site
 *             (same origin in production through a reverse proxy; the Angular dev proxy
 *             in development). This is a deliberate design choice, see README.
 */

/**
 * The CSRF cookie MUST be readable by JavaScript (httpOnly=false) so Angular can copy it
 * into the X-XSRF-TOKEN header. It carries no session authority by itself.
 */
function csrfCookieOptions(config) {
  return {
    httpOnly: false,
    secure: config.cookieSecure,
    sameSite: 'strict',
    path: '/',
  };
}

/**
 * Policy for the opaque server-side authentication session cookie.
 */
function authCookieOptions(config, { maxAgeMs, path = '/' } = {}) {
  const options = {
    httpOnly: true,
    secure: config.cookieSecure,
    sameSite: 'strict',
    path,
  };
  if (maxAgeMs !== undefined) options.maxAge = maxAgeMs;
  return options;
}

module.exports = { csrfCookieOptions, authCookieOptions };
