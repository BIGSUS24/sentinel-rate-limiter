'use strict';

const router = require('express').Router();
const healthController = require('../controllers/health.controller');

/**
 * @fileoverview Routes for service health checks.
 * @module routes/health
 */

router.get('/', healthController.health);
router.get('/ready', healthController.ready);

module.exports = router;
