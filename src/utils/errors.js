'use strict';

/**
 * @fileoverview Custom error classes for the Sentinel rate limiting gateway.
 * All operational errors extend AppError, enabling structured error handling
 * in the global error handler middleware.
 * @module utils/errors
 */

/**
 * Base application error class.
 * All custom errors should extend this class. Operational errors
 * (those we expect and can handle gracefully) set `isOperational = true`.
 *
 * @class AppError
 * @extends Error
 */
class AppError extends Error {
  /**
   * @param {string} message - Human-readable error message
   * @param {number} [statusCode=500] - HTTP status code
   * @param {string} [code='INTERNAL_ERROR'] - Machine-readable error code
   */
  constructor(message, statusCode = 500, code = 'INTERNAL_ERROR') {
    super(message);
    this.name = this.constructor.name;
    this.statusCode = statusCode;
    this.code = code;
    this.isOperational = true;
    Error.captureStackTrace(this, this.constructor);
  }
}

/**
 * 404 Not Found error.
 * Thrown when a requested resource does not exist.
 *
 * @class NotFoundError
 * @extends AppError
 */
class NotFoundError extends AppError {
  /**
   * @param {string} [message='Resource not found'] - Error message
   */
  constructor(message = 'Resource not found') {
    super(message, 404, 'NOT_FOUND');
  }
}

/**
 * 401 Unauthorized error.
 * Thrown when authentication is required but missing or invalid.
 *
 * @class UnauthorizedError
 * @extends AppError
 */
class UnauthorizedError extends AppError {
  /**
   * @param {string} [message='Unauthorized'] - Error message
   */
  constructor(message = 'Unauthorized') {
    super(message, 401, 'UNAUTHORIZED');
  }
}

/**
 * 403 Forbidden error.
 * Thrown when the authenticated user lacks permissions for the action.
 *
 * @class ForbiddenError
 * @extends AppError
 */
class ForbiddenError extends AppError {
  /**
   * @param {string} [message='Forbidden'] - Error message
   */
  constructor(message = 'Forbidden') {
    super(message, 403, 'FORBIDDEN');
  }
}

/**
 * 400 Validation error.
 * Thrown when request input fails validation checks.
 *
 * @class ValidationError
 * @extends AppError
 */
class ValidationError extends AppError {
  /**
   * @param {string} [message='Validation failed'] - Error message
   * @param {Array<{field: string, message: string, source: string}>|null} [details=null] - Validation failure details
   */
  constructor(message = 'Validation failed', details = null) {
    super(message, 400, 'VALIDATION_ERROR');
    this.details = details;
  }
}

/**
 * 409 Conflict error.
 * Thrown when a resource creation/update conflicts with existing state
 * (e.g., duplicate email registration).
 *
 * @class ConflictError
 * @extends AppError
 */
class ConflictError extends AppError {
  /**
   * @param {string} [message='Resource already exists'] - Error message
   */
  constructor(message = 'Resource already exists') {
    super(message, 409, 'CONFLICT');
  }
}

/**
 * 429 Rate Limit Exceeded error.
 * Thrown when a client exceeds their configured rate limit.
 * Carries rate limit metadata for response headers.
 *
 * @class RateLimitError
 * @extends AppError
 */
class RateLimitError extends AppError {
  /**
   * @param {number} retryAfter - Milliseconds until the client can retry
   * @param {number} limit - Maximum requests allowed in the window
   * @param {number} remaining - Remaining requests in the current window
   * @param {Date} resetAt - Timestamp when the rate limit window resets
   */
  constructor(retryAfter, limit, remaining, resetAt) {
    super('Rate limit exceeded', 429, 'RATE_LIMIT_EXCEEDED');
    this.retryAfter = retryAfter;
    this.limit = limit;
    this.remaining = remaining;
    this.resetAt = resetAt;
  }
}

module.exports = {
  AppError,
  NotFoundError,
  UnauthorizedError,
  ForbiddenError,
  ValidationError,
  ConflictError,
  RateLimitError,
};
