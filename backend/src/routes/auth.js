'use strict';

const crypto = require('node:crypto');
const express = require('express');
const { asyncHandler } = require('../utils/asyncHandler');
const { requireDb } = require('../middlewares/requireDb');
const { createAuthentication, hashSessionToken, SESSION_COOKIE } = require('../middlewares/authentication');
const { authCookieOptions } = require('../security/cookies');
const { hashPassword, verifyPassword } = require('../security/passwords');

const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function publicUser(user) {
  return {
    id: String(user._id),
    name: user.name,
    email: user.email,
    role: user.role,
  };
}

function invalidCredentials(res) {
  return res.status(401).json({
    success: false,
    code: 'INVALID_CREDENTIALS',
    message: 'The email or password is incorrect.',
  });
}

function validationError(res, message) {
  return res.status(400).json({ success: false, code: 'VALIDATION_ERROR', message });
}

async function createSession({ Session, user, req, res, config }) {
  const previousToken = req.cookies && req.cookies[SESSION_COOKIE];
  if (typeof previousToken === 'string' && previousToken.length <= 200) {
    await Session.deleteOne({ tokenHash: hashSessionToken(previousToken) });
  }

  const token = crypto.randomBytes(32).toString('base64url');
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);
  await Session.create({ user: user._id, tokenHash: hashSessionToken(token), expiresAt });
  res.cookie(
    SESSION_COOKIE,
    token,
    authCookieOptions(config, { maxAgeMs: SESSION_TTL_MS })
  );
  return publicUser(user);
}

function createAuthRouter({ monitor, config, getModels }) {
  const router = express.Router();
  const { authenticate } = createAuthentication({ getModels });

  router.post(
    '/register',
    requireDb(monitor),
    asyncHandler(async (req, res) => {
      const { User, Session } = await getModels();
      const body = req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {};
      const name = typeof body.name === 'string' ? body.name.trim() : '';
      const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
      const password = typeof body.password === 'string' ? body.password : '';

      if (name.length < 2 || name.length > 80) {
        return validationError(res, 'Name must be between 2 and 80 characters.');
      }
      if (email.length > 254 || !EMAIL_PATTERN.test(email)) {
        return validationError(res, 'Enter a valid email address.');
      }
      if (password.length < 12 || password.length > 128) {
        return validationError(res, 'Password must be between 12 and 128 characters.');
      }

      try {
        const user = await User.create({
          name,
          email,
          passwordHash: await hashPassword(password),
          role: 'candidate',
        });
        const safeUser = await createSession({ Session, user, req, res, config });
        return res.status(201).json({ success: true, data: safeUser });
      } catch (error) {
        if (error && error.code === 11000) {
          return res.status(409).json({
            success: false,
            code: 'ACCOUNT_EXISTS',
            message: 'An account with that email address already exists.',
          });
        }
        throw error;
      }
    })
  );

  router.post(
    '/login',
    requireDb(monitor),
    asyncHandler(async (req, res) => {
      const { User, Session } = await getModels();
      const body = req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {};
      const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
      const password = typeof body.password === 'string' ? body.password : '';
      if (email.length > 254 || !EMAIL_PATTERN.test(email) || password.length === 0 || password.length > 128) {
        return invalidCredentials(res);
      }

      const user = await User.findOne({ email }).select('+passwordHash');
      if (!user) {
        await hashPassword(password);
        return invalidCredentials(res);
      }
      if (!(await verifyPassword(password, user.passwordHash))) return invalidCredentials(res);

      const safeUser = await createSession({ Session, user, req, res, config });
      return res.status(200).json({ success: true, data: safeUser });
    })
  );

  router.get(
    '/me',
    requireDb(monitor),
    authenticate,
    (req, res) => res.status(200).json({ success: true, data: publicUser(req.authUser) })
  );

  router.post(
    '/logout',
    asyncHandler(async (req, res) => {
      const token = req.cookies && req.cookies[SESSION_COOKIE];
      try {
        if (typeof token === 'string' && token.length >= 40 && token.length <= 200) {
          const { Session } = await getModels();
          await Session.deleteOne({ tokenHash: hashSessionToken(token) });
        }
      } finally {
        res.clearCookie(SESSION_COOKIE, authCookieOptions(config));
      }
      return res.status(200).json({ success: true });
    })
  );

  return router;
}

module.exports = { createAuthRouter, SESSION_TTL_MS, publicUser };
