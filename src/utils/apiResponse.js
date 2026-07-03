'use strict';

/**
 * @fileoverview Standardized API response helpers for consistent JSON output.
 * Every response from Sentinel follows the same envelope format, making it
 * predictable for API consumers.
 * @module utils/apiResponse
 */

/**
 * Send a successful JSON response.
 *
 * @param {import('express').Response} res - Express response object
 * @param {*} data - Response payload
 * @param {number} [statusCode=200] - HTTP status code
 * @returns {void}
 */
function success(res, data, statusCode = 200) {
  res.status(statusCode).json({
    success: true,
    data,
    timestamp: new Date().toISOString(),
  });
}

/**
 * Send a 201 Created response.
 *
 * @param {import('express').Response} res - Express response object
 * @param {*} data - The newly created resource
 * @returns {void}
 */
function created(res, data) {
  res.status(201).json({
    success: true,
    data,
    timestamp: new Date().toISOString(),
  });
}

/**
 * Send a 204 No Content response (e.g., successful DELETE).
 *
 * @param {import('express').Response} res - Express response object
 * @returns {void}
 */
function noContent(res) {
  res.status(204).end();
}

/**
 * Send a paginated success response with pagination metadata.
 *
 * @param {import('express').Response} res - Express response object
 * @param {Array} data - Array of items for the current page
 * @param {Object} pagination - Pagination metadata
 * @param {number} pagination.page - Current page number (1-indexed)
 * @param {number} pagination.limit - Items per page
 * @param {number} pagination.total - Total number of items across all pages
 * @param {number} pagination.totalPages - Total number of pages
 * @param {boolean} pagination.hasNext - Whether a next page exists
 * @param {boolean} pagination.hasPrev - Whether a previous page exists
 * @returns {void}
 */
function paginated(res, data, pagination) {
  res.status(200).json({
    success: true,
    data,
    pagination: {
      page: pagination.page,
      limit: pagination.limit,
      total: pagination.total,
      totalPages: pagination.totalPages,
      hasNext: pagination.hasNext,
      hasPrev: pagination.hasPrev,
    },
    timestamp: new Date().toISOString(),
  });
}

/**
 * Send an error response. Formats the error into the standard envelope.
 * Handles AppError subclasses (with code, details, retryAfter) and
 * generic Error objects (mapped to 500).
 *
 * @param {import('express').Response} res - Express response object
 * @param {Error} err - The error to send
 * @returns {void}
 */
function error(res, err) {
  const statusCode = err.statusCode || 500;
  const responseBody = {
    success: false,
    error: {
      code: err.code || 'INTERNAL_ERROR',
      message: err.isOperational ? err.message : 'An unexpected error occurred',
    },
    timestamp: new Date().toISOString(),
  };

  // Attach validation details if present (ValidationError)
  if (err.details) {
    responseBody.error.details = err.details;
  }

  // Attach rate limit info if present (RateLimitError)
  if (err.retryAfter !== undefined) {
    responseBody.error.retryAfter = err.retryAfter;
  }
  if (err.limit !== undefined) {
    responseBody.error.limit = err.limit;
  }
  if (err.remaining !== undefined) {
    responseBody.error.remaining = err.remaining;
  }
  if (err.resetAt !== undefined) {
    responseBody.error.resetAt = err.resetAt;
  }

  res.status(statusCode).json(responseBody);
}

module.exports = {
  success,
  created,
  noContent,
  paginated,
  error,
};
