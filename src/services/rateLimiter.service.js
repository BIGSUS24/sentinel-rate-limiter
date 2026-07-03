'use strict';

/**
 * @fileoverview Rate limiter service for the Sentinel rate limiting gateway.
 * Acts as a facade over the rate limiter factory, selecting the correct
 * algorithm implementation based on the API key's configuration and
 * delegating the consume() call.
 * @module services/rateLimiter.service
 */

const { getLimiter } = require('../rate-limiters');
const logger = require('../config/logger');

class RateLimiterService {
  /**
   * Check rate limit for an API key using its configured algorithm.
   * Selects the limiter implementation from the factory and calls consume()
   * with the key's rate limit parameters.
   *
   * @param {string} apiKeyId - UUID of the API key (used as the rate limit bucket key)
   * @param {Object} apiKeyConfig - Rate limit configuration from the API key record
   * @param {string} apiKeyConfig.algorithm - Algorithm name (e.g., 'token-bucket', 'fixed-window')
   * @param {number} apiKeyConfig.maxRequests - Maximum requests allowed in the window
   * @param {number} apiKeyConfig.windowSizeMs - Window size in milliseconds
   * @param {number} [apiKeyConfig.burstCapacity] - Burst capacity for bucket algorithms
   * @param {number|string} [apiKeyConfig.refillRate] - Token refill rate per second
   * @returns {Promise<{allowed: boolean, remaining: number, retryAfter: number, resetAt: Date, limit: number}>}
   *   Rate limit check result
   */
  async checkLimit(apiKeyId, apiKeyConfig) {
    const limiter = getLimiter(apiKeyConfig.algorithm);

    logger.debug('Checking rate limit', {
      apiKeyId,
      algorithm: apiKeyConfig.algorithm,
      maxRequests: apiKeyConfig.maxRequests,
      windowSizeMs: apiKeyConfig.windowSizeMs,
    });

    return limiter.consume(apiKeyId, {
      maxRequests: apiKeyConfig.maxRequests,
      windowSizeMs: apiKeyConfig.windowSizeMs,
      burstCapacity: apiKeyConfig.burstCapacity,
      refillRate: parseFloat(apiKeyConfig.refillRate),
    });
  }
}

module.exports = new RateLimiterService();
