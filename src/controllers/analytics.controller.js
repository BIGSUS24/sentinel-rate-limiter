'use strict';

const analyticsService = require('../services/analytics.service');
const { success, paginated } = require('../utils/apiResponse');
const { parsePaginationQuery, buildPaginationMeta } = require('../utils/pagination');

/**
 * @fileoverview Analytics and usage metrics controller.
 * @module controllers/analytics
 */

/**
 * Get aggregated API usage stats (total, allowed, rate-limited requests, response times)
 * for the logged-in developer across all keys.
 *
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 * @returns {Promise<void>}
 */
async function getUsage(req, res) {
  const { startDate, endDate } = req.query;
  const stats = await analyticsService.getUsageStats(req.user.id, { startDate, endDate });
  success(res, stats);
}

/**
 * Get usage stats for a specific API key belonging to the developer.
 *
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 * @returns {Promise<void>}
 */
async function getKeyUsage(req, res) {
  const { keyId } = req.params;
  const { startDate, endDate } = req.query;
  const stats = await analyticsService.getKeyUsageStats(req.user.id, keyId, { startDate, endDate });
  success(res, stats);
}

/**
 * Get the most active endpoints accessed by the developer's keys,
 * indicating overall hit counts and rate-limited counts.
 *
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 * @returns {Promise<void>}
 */
async function getTopEndpoints(req, res) {
  const { limit, startDate, endDate } = req.query;
  const topEndpoints = await analyticsService.getTopEndpoints(req.user.id, {
    limit,
    startDate,
    endDate,
  });
  success(res, { endpoints: topEndpoints });
}

/**
 * Get a paginated log list of rate-limit hits (blocked requests)
 * for troubleshooting and pattern analysis.
 *
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 * @returns {Promise<void>}
 */
async function getRateLimitHits(req, res) {
  const { startDate, endDate } = req.query;
  const { page, limit } = parsePaginationQuery(req.query);
  const result = await analyticsService.getRateLimitHits(req.user.id, {
    page,
    limit,
    startDate,
    endDate,
  });
  paginated(res, result.hits, buildPaginationMeta(result.total, page, limit));
}

module.exports = {
  getUsage,
  getKeyUsage,
  getTopEndpoints,
  getRateLimitHits,
};
