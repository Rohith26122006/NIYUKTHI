'use strict';

const crypto = require('node:crypto');
const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const rateLimit = require('express-rate-limit');

const { createHealthRouter } = require('./routes/health');
const { createAuthRouter } = require('./routes/auth');
const { createJobsRouter } = require('./routes/jobs');
const { createApplicationsRouter } = require('./routes/applications');
const { createCandidateRouter } = require('./routes/candidate');
const { createStaffWorkflowRouter } = require('./routes/staff-workflows');
const { csrfProtection, csrfTokenHandler, originGuard } = require('./middlewares/csrf');
const { notFound, createErrorHandler } = require('./middlewares/errorHandler');

/**
 * Builds the Express app. It takes the database monitor as a dependency and never
 * connects to MongoDB itself, so the app can serve requests (health, CSRF, 503s)
 * whether or not the database is up.
 */
function createApp({ config, monitor, logger }) {
  const app = express();
  const startedAt = Date.now();
  const { getModels } = require('./models/provider');

  app.disable('x-powered-by');
  if (config.trustProxy > 0) app.set('trust proxy', config.trustProxy);

  app.use((req, res, next) => {
    req.id = crypto.randomUUID();
    res.set('X-Request-Id', req.id);
    next();
  });

  app.use(helmet());
  app.use('/api', (req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });

  app.use(originGuard(config));
  app.use(
    cors({
      origin: (origin, callback) => callback(null, !origin || config.clientOrigins.includes(origin)),
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
      allowedHeaders: ['Content-Type', 'X-File-Name', 'X-Document-Category', config.csrf.headerName],
      maxAge: 600, // browsers may cache a preflight answer for 10 minutes
    })
  );

  // Health is mounted before the general limiter: it is cheap, needs no database,
  // and the Angular shell polls it. It still has its own limit.
  app.use(
    '/api/health',
    rateLimit({
      windowMs: 60 * 1000,
      limit: 60,
      standardHeaders: 'draft-7',
      legacyHeaders: false,
      handler: (req, res) =>
        res.status(429).json({ success: false, code: 'RATE_LIMITED', message: 'Too many requests.' }),
    }),
    createHealthRouter({ monitor, startedAt })
  );

  app.use(
    '/api',
    rateLimit({
      windowMs: 15 * 60 * 1000,
      limit: 300,
      standardHeaders: 'draft-7',
      legacyHeaders: false,
      handler: (req, res) =>
        res.status(429).json({
          success: false,
          code: 'RATE_LIMITED',
          message: 'Too many requests. Please try again later.',
        }),
    })
  );

  app.use(express.json({ limit: '10kb' }));
  app.use(cookieParser());

  app.get('/api/csrf-token', csrfTokenHandler(config));
  const authRateLimit = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    skipSuccessfulRequests: true,
    handler: (req, res) =>
      res.status(429).json({
        success: false,
        code: 'RATE_LIMITED',
        message: 'Too many authentication attempts. Please wait before trying again.',
      }),
  });
  app.post('/api/auth/login', authRateLimit);
  app.post('/api/auth/register', authRateLimit);
  app.use('/api', csrfProtection(config));
  app.use('/api/auth', createAuthRouter({ monitor, config, getModels }));
  app.use('/api', createJobsRouter({ monitor, getModels }));
  app.use('/api', createApplicationsRouter({ monitor, getModels }));
  app.use('/api', createCandidateRouter({ monitor, getModels }));
  app.use('/api', createStaffWorkflowRouter({ monitor, getModels }));

  app.use(notFound);
  app.use(createErrorHandler({ logger, monitor }));

  return app;
}

module.exports = { createApp };
