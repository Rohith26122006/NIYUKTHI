'use strict';

const crypto = require('node:crypto');
const mongoose = require('mongoose');
const { asyncHandler } = require('../utils/asyncHandler');

const SESSION_COOKIE = 'niyukthi_session';

function hashSessionToken(token) {
  return crypto.createHash('sha256').update(token, 'utf8').digest('hex');
}

function unauthorized(res) {
  return res.status(401).json({
    success: false,
    code: 'AUTHENTICATION_REQUIRED',
    message: 'Please sign in to continue.',
  });
}

function createAuthentication({ Session, getModels }) {
  const authenticate = asyncHandler(async (req, res, next) => {
    const token = req.cookies && req.cookies[SESSION_COOKIE];
    if (typeof token !== 'string' || token.length < 40 || token.length > 200) {
      return unauthorized(res);
    }

    const loadedModels = getModels ? await getModels() : null;
    const SessionModel = loadedModels ? loadedModels.Session : Session;
    const session = await SessionModel.findOne({
      tokenHash: hashSessionToken(token),
      expiresAt: mongoose.trusted({ $gt: new Date() }),
    }).populate('user', 'name email role createdAt');

    if (!session || !session.user) return unauthorized(res);
    req.authUser = session.user;
    req.authSession = session;
    return next();
  });

  const requireRole = (...roles) => (req, res, next) => {
    if (!req.authUser) return unauthorized(res);
    if (!roles.includes(req.authUser.role)) {
      return res.status(403).json({
        success: false,
        code: 'FORBIDDEN',
        message: 'You do not have permission to perform this action.',
      });
    }
    return next();
  };

  return { authenticate, requireRole };
}

module.exports = { SESSION_COOKIE, hashSessionToken, createAuthentication };
