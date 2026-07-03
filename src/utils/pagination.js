'use strict';

/**
 * @fileoverview Pagination utilities for parsing query parameters and
 * building pagination metadata for list endpoints.
 * @module utils/pagination
 */

/**
 * Default number of items per page when not specified in the query.
 * @constant {number}
 */
const DEFAULT_LIMIT = 20;

/**
 * Maximum number of items per page to prevent excessive DB queries.
 * @constant {number}
 */
const MAX_LIMIT = 100;

/**
 * Default page number when not specified in the query.
 * @constant {number}
 */
const DEFAULT_PAGE = 1;

/**
 * Parse pagination parameters from an Express query object.
 * Clamps values to safe ranges and computes the SQL offset.
 *
 * @param {Object} query - Express req.query object
 * @param {string|number} [query.page] - Requested page number (1-indexed)
 * @param {string|number} [query.limit] - Requested items per page
 * @returns {{ page: number, limit: number, offset: number }}
 *   page   — Validated page number (>= 1)
 *   limit  — Validated limit (1..MAX_LIMIT)
 *   offset — Computed SQL OFFSET value
 */
function parsePaginationQuery(query = {}) {
  let page = parseInt(query.page, 10);
  let limit = parseInt(query.limit, 10);

  // Apply defaults for NaN or out-of-range values
  if (Number.isNaN(page) || page < 1) {
    page = DEFAULT_PAGE;
  }

  if (Number.isNaN(limit) || limit < 1) {
    limit = DEFAULT_LIMIT;
  }

  if (limit > MAX_LIMIT) {
    limit = MAX_LIMIT;
  }

  const offset = (page - 1) * limit;

  return { page, limit, offset };
}

/**
 * Build pagination metadata for a list response.
 *
 * @param {number} total - Total number of items matching the query (across all pages)
 * @param {number} page - Current page number (1-indexed)
 * @param {number} limit - Items per page
 * @returns {{ page: number, limit: number, total: number, totalPages: number, hasNext: boolean, hasPrev: boolean }}
 */
function buildPaginationMeta(total, page, limit) {
  const totalPages = Math.ceil(total / limit) || 0;

  return {
    page,
    limit,
    total,
    totalPages,
    hasNext: page < totalPages,
    hasPrev: page > 1,
  };
}

module.exports = {
  parsePaginationQuery,
  buildPaginationMeta,
  DEFAULT_LIMIT,
  MAX_LIMIT,
  DEFAULT_PAGE,
};
