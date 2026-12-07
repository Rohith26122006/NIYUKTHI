'use strict';

const express = require('express');
const { healthHandler, liveHandler, readyHandler } = require('./healthHandlers');

function createHealthRouter(deps) {
  const router = express.Router();
  router.get('/', healthHandler(deps));
  router.get('/live', liveHandler());
  router.get('/ready', readyHandler(deps));
  return router;
}

module.exports = { createHealthRouter };
