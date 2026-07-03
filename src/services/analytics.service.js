'use strict';

/**
 * @fileoverview Analytics service for the Sentinel rate limiting gateway.
 * Provides aggregated usage stats, per-key metrics, top endpoints, and
 * rate limit hit reports. Delegates to the AnalyticsModel for data access
 * and adds date-defaulting and ownership verification logic.
 * @module services/analytics.service
 */

const logger = require('../config/logger');
const AnalyticsModel = require('../models/analytics.model');
const ApiKeyModel = require('../models/apiKey.model');
const { NotFoundError, ForbiddenError } = require('../utils/errors');

/** Default analytics window: 24 hours */
const DEFAULT_WINDOW_MS = 24 * 60 * 60 * 1000;

class AnalyticsService {
  /**
   * Get aggregated usage statistics for all of a user's API keys.
   * Defaults to the last 24 hours if dates are not provided.
   *
   * @param {string} userId - UUID of the user
   * @param {Object} opts - Query options
   * @param {string} [opts.startDate] - ISO 8601 start date
   * @param {string} [opts.endDate] - ISO 8601 end date
   * @returns {Promise<Object>} Aggregated usage statistics
   */
  async getUsageStats(userId, { startDate, endDate } = {}) {
    const { start, end } = this._defaultDates(startDate, endDate);

    logger.debug('Fetching usage stats', { userId, startDate: start, endDate: end });

    return AnalyticsModel.getUsageStats(userId, { startDate: start, endDate: end });
  }

  /**
   * Get usage statistics for a specific API key.
   * Verifies that the requesting user owns the key before returning data.
   *
   * @param {string} userId - UUID of the requesting user
   * @param {string} apiKeyId - UUID of the API key
   * @param {Object} opts - Query options
   * @param {string} [opts.startDate] - ISO 8601 start date
   * @param {string} [opts.endDate] - ISO 8601 end date
   * @returns {Promise<Object>} Per-key usage statistics
   * @throws {NotFoundError} If the API key does not exist
   * @throws {ForbiddenError} If the user does not own the key
   */
  async getKeyUsageStats(userId, apiKeyId, { startDate, endDate } = {}) {
    await this._verifyKeyOwnership(userId, apiKeyId);

    const { start, end } = this._defaultDates(startDate, endDate);

    logger.debug('Fetching key usage stats', { userId, apiKeyId, startDate: start, endDate: end });

    return AnalyticsModel.getKeyUsageStats(apiKeyId, { startDate: start, endDate: end });
  }

  /**
   * Get the top endpoints by request count for a user's keys.
   *
   * @param {string} userId - UUID of the user
   * @param {Object} opts - Query options
   * @param {number} [opts.limit=10] - Number of top endpoints to return
   * @param {string} [opts.startDate] - ISO 8601 start date
   * @param {string} [opts.endDate] - ISO 8601 end date
   * @returns {Promise<Array>} Top endpoints sorted by request count descending
   */
  async getTopEndpoints(userId, { limit = 10, startDate, endDate } = {}) {
    const { start, end } = this._defaultDates(startDate, endDate);

    logger.debug('Fetching top endpoints', { userId, limit, startDate: start, endDate: end });

    return AnalyticsModel.getTopEndpoints(userId, { limit, startDate: start, endDate: end });
  }

  /**
   * Get rate limit hit events for a user's keys.
   *
   * @param {string} userId - UUID of the user
   * @param {Object} opts - Query and pagination options
   * @param {number} [opts.page=1] - Page number
   * @param {number} [opts.limit=20] - Items per page
   * @param {string} [opts.startDate] - ISO 8601 start date
   * @param {string} [opts.endDate] - ISO 8601 end date
   * @returns {Promise<Object>} Paginated rate limit hit records
   */
  async getRateLimitHits(userId, { page = 1, limit = 20, startDate, endDate } = {}) {
    const { start, end } = this._defaultDates(startDate, endDate);

    logger.debug('Fetching rate limit hits', { userId, page, limit, startDate: start, endDate: end });

    return AnalyticsModel.getRateLimitHits(userId, { page, limit, startDate: start, endDate: end });
  }

  /**
   * Default start and end dates to the last 24 hours if not provided.
   *
   * @param {string|undefined} startDate - Optional ISO 8601 start date
   * @param {string|undefined} endDate - Optional ISO 8601 end date
   * @returns {{start: string, end: string}} Resolved start and end ISO strings
   * @private
   */
  _defaultDates(startDate, endDate) {
    const end = endDate || new Date().toISOString();
    const start = startDate || new Date(Date.now() - DEFAULT_WINDOW_MS).toISOString();
    return { start, end };
  }

  /**
   * Verify that a user owns a specific API key.
   *
   * @param {string} userId - UUID of the requesting user
   * @param {string} apiKeyId - UUID of the API key
   * @returns {Promise<Object>} The API key record
   * @throws {NotFoundError} If the key does not exist
   * @throws {ForbiddenError} If the user does not own the key
   * @private
   */
  async _verifyKeyOwnership(userId, apiKeyId) {
    const apiKey = await ApiKeyModel.findById(apiKeyId);
    if (!apiKey) {
      throw new NotFoundError('API key not found');
    }

    if (apiKey.user_id !== userId) {
      throw new ForbiddenError('You do not have access to this API key');
    }

    return apiKey;
  }
}

module.exports = new AnalyticsService();
