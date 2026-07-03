'use strict';

const BaseLimiter = require('./base.limiter');
const { redis, scriptShas } = require('../config/redis');
const logger = require('../config/logger');

/**
 * @module SlidingWindowCounterLimiter
 * @description Sliding window counter rate limiter implementation.
 *
 * Approximates a sliding window by keeping counters for the current and
 * previous fixed windows, then computing a weighted average based on
 * how far the current time has progressed into the current window.
 *
 * This is a good middle ground: more accurate than a fixed window,
 * and much more memory-efficient than the sliding window log.
 *
 * Redis key pattern:
 *   - Current window: rl:swc:{key}:{currentWindowId}
 *   - Previous window: rl:swc:{key}:{prevWindowId}
 *
 * Uses: src/lua/sliding-window-counter.lua
 */
class SlidingWindowCounterLimiter extends BaseLimiter {
  constructor() {
    super('sliding-window-counter');
  }

  /**
   * Attempt to consume a rate limit token using the sliding window counter algorithm.
   *
   * @param {string} key - The rate limit key
   * @param {Object} config - Rate limit configuration
   * @param {number} config.maxRequests - Maximum requests allowed in the window
   * @param {number} config.windowSizeMs - Window size in milliseconds
   * @returns {Promise<{allowed: boolean, remaining: number, retryAfter: number, resetAt: Date, limit: number}>}
   */
  async consume(key, config) {
    const { maxRequests, windowSizeMs } = config;
    const nowMs = Date.now();

    // Compute window IDs
    const currentWindowId = Math.floor(nowMs / windowSizeMs);
    const prevWindowId = currentWindowId - 1;

    const currentKey = `rl:swc:${key}:${currentWindowId}`;
    const prevKey = `rl:swc:${key}:${prevWindowId}`;

    logger.debug('SlidingWindowCounterLimiter.consume()', {
      key,
      currentWindowId,
      prevWindowId,
      maxRequests,
      windowSizeMs,
    });

    const result = await redis.evalsha(
      scriptShas['sliding-window-counter'],
      2,            // number of KEYS
      currentKey,   // KEYS[1]
      prevKey,      // KEYS[2]
      maxRequests,  // ARGV[1]
      windowSizeMs, // ARGV[2]
      nowMs         // ARGV[3]
    );

    // Lua returns: [allowed (0/1), remaining, retryAfterMs, weightedCount]
    const [allowed, remaining, retryAfterMs] = result;

    // Reset happens at the end of the current fixed window
    const resetAt = new Date((currentWindowId + 1) * windowSizeMs);

    return {
      allowed: allowed === 1,
      remaining: Number(remaining),
      retryAfter: Number(retryAfterMs),
      resetAt,
      limit: maxRequests,
    };
  }
}

module.exports = SlidingWindowCounterLimiter;
