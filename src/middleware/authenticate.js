'use strict';

/**
 * @fileoverview JWT authentication middleware for the Sentinel API.
 * Provides both mandatory (`authenticate`) and optional (`optionalAuth`)
 * authentication strategies.
 * @module middleware/authenticate
 */

const jwt = require('jsonwebtoken');
const config = require('../config');
const { UnauthorizedError } = require('../utils/errors');
const logger = require('../config/logger');

/**
 * Extract a Bearer token from the Authorization header.
 *
 * @param {import('express').Request} req - Express request object
 * @returns {string|null} The raw JWT string, or null if not present/malformed
 */
function extractBearerToken(req) {
  const authHeader = req.headers.authorization;
  if (!authHeader) {
    return null;
  }

  const parts = authHeader.split(' ');
  if (parts.length !== 2 || parts[0] !== 'Bearer') {
    return null;
  }

  return parts[1];
}

/**
 * Verify and decode a JWT token.
 *
 * @param {string} token - Raw JWT string
 * @returns {Promise<{ id: string, email: string, role: string }>} Decoded payload
 * @throws {UnauthorizedError} If the token is invalid, expired, or malformed
 */
async function verifyToken(token) {
  try {
    const decoded = jwt.verify(token, config.jwt.secret);
    return {
      id: decoded.id || decoded.sub,
      email: decoded.email,
      role: decoded.role || 'user',
    };
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      throw new UnauthorizedError('Token has expired');
    }
    if (err.name === 'JsonWebTokenError') {
      throw new UnauthorizedError('Invalid token');
    }
    if (err.name === 'NotBeforeError') {
      throw new UnauthorizedError('Token is not yet active');
    }
    throw new UnauthorizedError('Authentication failed');
  }
}

/**
 * Mandatory JWT authentication middleware.
 * Extracts and verifies the Bearer token from the Authorization header.
 * On success, attaches the decoded user to `req.user`.
 * On failure, throws an UnauthorizedError.
 *
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 * @param {import('express').NextFunction} next
 * @returns {Promise<void>}
 */
async function authenticate(req, res, next) {
  try {
    const token = extractBearerToken(req);
    if (!token) {
      throw new UnauthorizedError('Authentication token is required');
    }

    req.user = await verifyToken(token);
    logger.debug(`Authenticated user: ${req.user.id}`, {
      userId: req.user.id,
      email: req.user.email,
      requestId: req.id,
    });

    next();
  } catch (err) {
    next(err);
  }
}

/**
 * Optional JWT authentication middleware.
 * Attempts to extract and verify a Bearer token. If a valid token is present,
 * attaches the decoded user to `req.user`. If no token is present, continues
 * without error (req.user will be undefined). If a token IS present but invalid,
 * still throws an UnauthorizedError to prevent using bad tokens silently.
 *
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 * @param {import('express').NextFunction} next
 * @returns {Promise<void>}
 */
async function optionalAuth(req, res, next) {
  try {
    const token = extractBearerToken(req);
    if (!token) {
      // No token provided — that's fine for optional auth
      return next();
    }

    req.user = await verifyToken(token);
    logger.debug(`Optional auth: authenticated user ${req.user.id}`, {
      userId: req.user.id,
      requestId: req.id,
    });

    next();
  } catch (err) {
    // If a token was provided but is invalid, still reject it
    next(err);
  }
}

module.exports = {
  authenticate,
  optionalAuth,
};
