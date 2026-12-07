'use strict';

const { isDbConnectivityError } = require('../db/errorCodes');
const { sendDatabaseUnavailable } = require('./requireDb');

function notFound(req, res) {
  res.status(404).json({ success: false, code: 'NOT_FOUND', message: 'Resource not found.' });
}

/**
 * Last-resort error handler. Responses are deliberately generic: no stack traces,
 * no driver messages, no internal paths. Details go to the server log with a request id
 * that the user can quote to support.
 */
function createErrorHandler({ logger, monitor }) {
  // eslint-disable-next-line no-unused-vars
  return (err, req, res, next) => {
    if (res.headersSent) return next(err);

    if (err && err.type === 'entity.parse.failed') {
      return res.status(400).json({
        success: false,
        code: 'INVALID_JSON',
        message: 'The request body is not valid JSON.',
      });
    }
    if (err && err.type === 'entity.too.large') {
      return res.status(413).json({
        success: false,
        code: 'PAYLOAD_TOO_LARGE',
        message: 'The request body is too large.',
      });
    }

    if (isDbConnectivityError(err)) {
      logger.warn('Request failed because the database is unreachable', {
        requestId: req.id,
        error: err,
      });
      return sendDatabaseUnavailable(res, monitor);
    }

    logger.error('Unhandled error', { requestId: req.id, error: err });
    return res.status(500).json({
      success: false,
      code: 'INTERNAL_ERROR',
      message: 'Something went wrong on our side.',
      requestId: req.id,
    });
  };
}

module.exports = { notFound, createErrorHandler };
