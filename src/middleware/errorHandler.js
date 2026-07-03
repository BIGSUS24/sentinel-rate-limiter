'use strict';

/**
 * @fileoverview Global error handler middleware for Express.
 * Catches all errors thrown or passed via `next(err)` and returns a
 * consistent JSON error response. Differentiates between operational
 * errors (expected) and programming errors (unexpected).
 * @module middleware/errorHandler
 */

const logger = require('../config/logger');
const { error: sendError } = require('../utils/apiResponse');
const config = require('../config');

/**
 * Global error handler middleware.
 *
 * Error classification:
 *  1. **AppError (isOperational=true)** — Expected errors with proper status codes.
 *     - RateLimitError: adds Retry-After header.
 *     - ValidationError: includes field-level details.
 *  2. **Joi ValidationError** — From the validator middleware; mapped to 400.
 *  3. **JWT errors** — JsonWebTokenError, TokenExpiredError; mapped to 401.
 *  4. **Unknown errors** — Logged with full stack trace; returns generic 500.
 *
 * In development mode, the stack trace is included in the response body
 * for debugging convenience.
 *
 * @param {Error} err - The error object
 * @param {import('express').Request} req - Express request
 * @param {import('express').Response} res - Express response
 * @param {import('express').NextFunction} _next - Express next (unused, but required for Express to recognize 4-arg error handler)
 * @returns {void}
 */
// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, _next) {
  // Prevent double-sending if headers are already flushed
  if (res.headersSent) {
    logger.error('Error after headers sent', {
      error: err.message,
      stack: err.stack,
      requestId: req.id,
    });
    return;
  }

  // ── 1. Operational AppErrors (our custom hierarchy) ──────────────────
  if (err.isOperational) {
    // RateLimitError — set the Retry-After header
    if (err.code === 'RATE_LIMIT_EXCEEDED' && err.retryAfter) {
      const retryAfterSeconds = Math.ceil(err.retryAfter / 1000);
      res.setHeader('Retry-After', retryAfterSeconds);
    }

    // Log at appropriate level
    if (err.statusCode >= 500) {
      logger.error(err.message, {
        code: err.code,
        statusCode: err.statusCode,
        requestId: req.id,
        path: req.originalUrl,
        method: req.method,
        stack: err.stack,
      });
    } else {
      logger.warn(err.message, {
        code: err.code,
        statusCode: err.statusCode,
        requestId: req.id,
        path: req.originalUrl,
        method: req.method,
      });
    }

    const responseBody = buildErrorResponse(err);
    return res.status(err.statusCode).json(responseBody);
  }

  // ── 2. Joi ValidationError (from validate middleware or direct use) ──
  if (err.isJoi || (err.name === 'ValidationError' && err.details && Array.isArray(err.details))) {
    const details = err.details.map((d) => ({
      field: d.path ? d.path.join('.') : d.context?.key || 'unknown',
      message: d.message,
    }));

    logger.warn('Joi validation failed', {
      details,
      requestId: req.id,
      path: req.originalUrl,
    });

    return res.status(400).json({
      success: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Validation failed',
        details,
      },
      timestamp: new Date().toISOString(),
    });
  }

  // ── 3. JWT errors ────────────────────────────────────────────────────
  if (err.name === 'JsonWebTokenError') {
    logger.warn('Invalid JWT token', { requestId: req.id, error: err.message });
    return res.status(401).json({
      success: false,
      error: {
        code: 'UNAUTHORIZED',
        message: 'Invalid authentication token',
      },
      timestamp: new Date().toISOString(),
    });
  }

  if (err.name === 'TokenExpiredError') {
    logger.warn('Expired JWT token', { requestId: req.id });
    return res.status(401).json({
      success: false,
      error: {
        code: 'UNAUTHORIZED',
        message: 'Authentication token has expired',
      },
      timestamp: new Date().toISOString(),
    });
  }

  if (err.name === 'NotBeforeError') {
    logger.warn('JWT not yet active', { requestId: req.id });
    return res.status(401).json({
      success: false,
      error: {
        code: 'UNAUTHORIZED',
        message: 'Authentication token is not yet active',
      },
      timestamp: new Date().toISOString(),
    });
  }

  // ── 4. Unexpected / programming errors ───────────────────────────────
  logger.error('Unhandled error', {
    error: err.message,
    name: err.name,
    stack: err.stack,
    requestId: req.id,
    path: req.originalUrl,
    method: req.method,
  });

  const statusCode = err.statusCode || 500;
  const responseBody = {
    success: false,
    error: {
      code: 'INTERNAL_ERROR',
      message: 'An unexpected error occurred',
    },
    timestamp: new Date().toISOString(),
  };

  // In development, include the stack trace for debugging
  if (config.isDev) {
    responseBody.error.message = err.message;
    responseBody.error.stack = err.stack;
    responseBody.error.name = err.name;
  }

  return res.status(statusCode).json(responseBody);
}

/**
 * Build the standard error response body from an operational AppError.
 *
 * @param {import('../utils/errors').AppError} err
 * @returns {Object} JSON response body
 */
function buildErrorResponse(err) {
  const body = {
    success: false,
    error: {
      code: err.code,
      message: err.message,
    },
    timestamp: new Date().toISOString(),
  };

  // ValidationError — attach field details
  if (err.details) {
    body.error.details = err.details;
  }

  // RateLimitError — attach rate-limit metadata
  if (err.retryAfter !== undefined) {
    body.error.retryAfter = err.retryAfter;
  }
  if (err.limit !== undefined) {
    body.error.limit = err.limit;
  }
  if (err.remaining !== undefined) {
    body.error.remaining = err.remaining;
  }
  if (err.resetAt !== undefined) {
    body.error.resetAt = err.resetAt;
  }

  // In development, include the stack trace
  if (config.isDev) {
    body.error.stack = err.stack;
  }

  return body;
}

/**
 * 404 catch-all middleware.
 * Mount this AFTER all routes to handle requests to undefined endpoints.
 *
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 * @returns {void}
 */
function notFoundHandler(req, res) {
  res.status(404).json({
    success: false,
    error: {
      code: 'NOT_FOUND',
      message: `Cannot ${req.method} ${req.originalUrl}`,
    },
    timestamp: new Date().toISOString(),
  });
}

module.exports = {
  errorHandler,
  notFoundHandler,
};
