'use strict';

const router = require('express').Router();
const authController = require('../controllers/auth.controller');
const { authenticate } = require('../middleware/authenticate');
const validate = require('../middleware/validator');
const authSchemas = require('../validators/auth.validator');

/**
 * @fileoverview Routes for user authentication.
 * @module routes/auth
 */

router.post('/register', validate(authSchemas.register), authController.register);
router.post('/login', validate(authSchemas.login), authController.login);
router.post('/refresh', validate(authSchemas.refreshToken), authController.refreshToken);
router.get('/me', authenticate, authController.getMe);

module.exports = router;
