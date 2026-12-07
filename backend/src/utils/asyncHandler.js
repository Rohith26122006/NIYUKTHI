'use strict';

/**
 * Express 4 does not catch rejected promises from async route handlers. Without this wrapper
 * such a rejection becomes an unhandled rejection (which, by policy, shuts the process down).
 * Every async route handler MUST be wrapped. Phase 2 routes will use it; it is added now so the
 * convention exists before the first async handler.
 */
const asyncHandler = (fn) => (req, res, next) => {
  Promise.resolve()
    .then(() => fn(req, res, next))
    .catch(next);
};

module.exports = { asyncHandler };
