'use strict';

const router = require('express').Router();
const apiKeyController = require('../controllers/apiKey.controller');
const { authenticate } = require('../middleware/authenticate');
const validate = require('../middleware/validator');
const apiKeySchemas = require('../validators/apiKey.validator');

/**
 * @fileoverview Routes for API key configuration management.
 * All routes require JWT authentication.
 * @module routes/apiKey
 */

router.use(authenticate);

router.post(
  '/',
  validate(apiKeySchemas.createApiKey),
  apiKeyController.create
);

router.get(
  '/',
  validate(apiKeySchemas.listApiKeys),
  apiKeyController.list
);

router.get(
  '/:id',
  validate(apiKeySchemas.getApiKey),
  apiKeyController.getById
);

router.patch(
  '/:id',
  validate(apiKeySchemas.updateApiKey),
  apiKeyController.update
);

router.delete(
  '/:id',
  validate(apiKeySchemas.getApiKey),
  apiKeyController.revoke
);

router.post(
  '/:id/rotate',
  validate(apiKeySchemas.getApiKey),
  apiKeyController.rotate
);

module.exports = router;
