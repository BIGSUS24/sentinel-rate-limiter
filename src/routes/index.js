'use strict';

const router = require('express').Router();

/**
 * @fileoverview Central API routes aggregator.
 * Maps endpoints to respective modules.
 * @module routes/index
 */

router.use('/auth', require('./auth.routes'));
router.use('/api-keys', require('./apiKey.routes'));
router.use('/analytics', require('./analytics.routes'));
router.use('/gateway', require('./gateway.routes'));
router.use('/health', require('./health.routes'));

module.exports = router;
