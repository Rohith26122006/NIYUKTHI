'use strict';

/**
 * Exponential backoff with "equal jitter".
 *   ceiling = min(maxMs, minMs * 2^attempt)
 *   delay   = ceiling/2 + random * ceiling/2        -> always within [ceiling/2, ceiling]
 * The jitter stops several instances from hammering a recovering database in lockstep,
 * while the lower bound keeps retries from collapsing to ~0 ms.
 *
 * @param {object} p
 * @param {number} p.attempt   zero-based retry number
 * @param {number} p.minMs
 * @param {number} p.maxMs
 * @param {() => number} [p.random]  injectable for tests, returns [0,1)
 */
function computeDelay({ attempt, minMs, maxMs, random = Math.random }) {
  const safeAttempt = Math.max(0, Math.min(Math.floor(attempt), 30)); // avoid 2**n overflow
  const ceiling = Math.min(maxMs, minMs * 2 ** safeAttempt);
  const half = ceiling / 2;
  return Math.max(1, Math.round(half + random() * half));
}

module.exports = { computeDelay };
