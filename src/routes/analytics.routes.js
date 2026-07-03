'use strict';

const router = require('express').Router();
const analyticsController = require('../controllers/analytics.controller');
const { authenticate } = require('../middleware/authenticate');
const validate = require('../middleware/validator');
const analyticsSchemas = require('../validators/analytics.validator');

/**
 * @fileoverview Routes for querying usage statistics and rate limiting logs.
 * All routes require JWT authentication.
 * @module routes/analytics
 */

router.use(authenticate);

router.get(
  '/usage',
  validate(analyticsSchemas.getUsage),
  analyticsController.getUsage
);

router.get(
  '/usage/:keyId',
  validate(analyticsSchemas.getKeyUsage),
  analyticsController.getKeyUsage
);

router.get(
  '/top-endpoints',
  validate(analyticsSchemas.getTopEndpoints),
  analyticsController.getTopEndpoints
);

router.get(
  '/rate-limit-hits',
  validate(analyticsSchemas.getRateLimitHits),
  analyticsController.getRateLimitHits
);

module.exports = router;
