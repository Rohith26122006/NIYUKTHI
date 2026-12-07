'use strict';

const crypto = require('node:crypto');

/**
 * CSRF token = <random nonce>.<HMAC-SHA256(nonce, server secret)>
 * Used with the "double-submit cookie" pattern: the browser holds the token in a cookie,
 * the Angular app echoes it in the X-XSRF-TOKEN header, and the server requires both to
 * match AND the signature to be valid. The signature stops an attacker who can only
 * plant a cookie (e.g. from a sibling subdomain) from forging a matching pair.
 */

function sign(nonce, secret) {
  return crypto.createHmac('sha256', secret).update(nonce).digest('base64url');
}

function generateToken(secret) {
  const nonce = crypto.randomBytes(32).toString('base64url');
  return `${nonce}.${sign(nonce, secret)}`;
}

function safeEqual(a, b) {
  const left = Buffer.from(String(a));
  const right = Buffer.from(String(b));
  if (left.length !== right.length) return false;
  return crypto.timingSafeEqual(left, right);
}

function isValidToken(token, secret) {
  if (typeof token !== 'string' || token.length === 0 || token.length > 200) return false;
  const dot = token.indexOf('.');
  if (dot <= 0) return false;
  const nonce = token.slice(0, dot);
  const signature = token.slice(dot + 1);
  return safeEqual(signature, sign(nonce, secret));
}

module.exports = { generateToken, isValidToken, safeEqual };
