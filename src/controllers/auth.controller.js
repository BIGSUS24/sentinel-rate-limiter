'use strict';

const authService = require('../services/auth.service');
const { success, created } = require('../utils/apiResponse');
const { NotFoundError } = require('../utils/errors');
const User = require('../models/user.model');

/**
 * @fileoverview Authentication controller handling user accounts and login sessions.
 * @module controllers/auth
 */

/**
 * Handle new developer registration.
 *
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 * @returns {Promise<void>}
 */
async function register(req, res) {
  const { email, password, name } = req.body;
  const result = await authService.register({ email, password, name });
  created(res, result);
}

/**
 * Handle user credentials verification and session creation.
 * Returns an access token (JWT) and refresh token.
 *
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 * @returns {Promise<void>}
 */
async function login(req, res) {
  const { email, password } = req.body;
  const result = await authService.login({ email, password });
  success(res, result);
}

/**
 * Exchange a valid refresh token for a new set of access/refresh tokens.
 *
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 * @returns {Promise<void>}
 */
async function refreshToken(req, res) {
  const { refreshToken: token } = req.body;
  const result = await authService.refreshToken(token);
  success(res, result);
}

/**
 * Retrieve the currently authenticated user's profile.
 *
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 * @returns {Promise<void>}
 */
async function getMe(req, res) {
  const user = await User.findById(req.user.id);
  if (!user) {
    throw new NotFoundError('User profile not found');
  }
  
  // Exclude password_hash
  const { passwordHash, ...profile } = user;
  success(res, { user: profile });
}

module.exports = {
  register,
  login,
  refreshToken,
  getMe,
};
