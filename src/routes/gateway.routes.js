'use strict';

const router = require('express').Router();
const gatewayController = require('../controllers/gateway.controller');
const { apiKeyAuth } = require('../middleware/apiKeyAuth');
const rateLimiterMiddleware = require('../middleware/rateLimiter');

/**
 * @fileoverview Routes for simulated backend APIs.
 * All routes require a valid API key and check the configured rate limit.
 * @module routes/gateway
 */

router.use(apiKeyAuth);
router.use(rateLimiterMiddleware());

router.get('/ping', gatewayController.ping);
router.get('/resource', gatewayController.getResource);
router.post('/resource', gatewayController.createResource);
router.get('/slow', gatewayController.slowEndpoint);
router.get('/burst', gatewayController.burstTest);

module.exports = router;
