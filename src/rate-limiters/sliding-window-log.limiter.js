'use strict';

const crypto = require('crypto');
const BaseLimiter = require('./base.limiter');
const { redis, scriptShas } = require('../config/redis');
const logger = require('../config/logger');

/**
 * @module SlidingWindowLogLimiter
 * @description Sliding window log rate limiter implementation.
 *
 * Maintains a sorted set of request timestamps. On each request, entries
 * outside the window are purged and the remaining count is checked.
 * This gives a perfectly accurate sliding window at the cost of higher
 * memory usage (one sorted-set member per request).
 *
 * Redis key pattern: rl:swl:{key}
 * Uses: src/lua/sliding-window-log.lua
 */
class SlidingWindowLogLimiter extends BaseLimiter {
  constructor() {
    super('sliding-window-log');
  }

  /**
   * Attempt to consume a rate limit token using the sliding window log algorithm.
   *
   * @param {string} key - The rate limit key
   * @param {Object} config - Rate limit configuration
   * @param {number} config.maxRequests - Maximum requests allowed in the sliding window
   * @param {number} config.windowSizeMs - Sliding window size in milliseconds
   * @returns {Promise<{allowed: boolean, remaining: number, retryAfter: number, resetAt: Date, limit: number}>}
   */
  async consume(key, config) {
    const { maxRequests, windowSizeMs } = config;
    const nowMs = Date.now();

    const redisKey = `rl:swl:${key}`;

    // Generate a unique request ID: timestamp + random bytes to avoid collisions
    // even under high concurrency within the same millisecond
    const uniqueRequestId = `${nowMs}:${crypto.randomBytes(8).toString('hex')}`;

    logger.debug('SlidingWindowLogLimiter.consume()', {
      key,
      redisKey,
      maxRequests,
      windowSizeMs,
      nowMs,
    });

    const result = await redis.evalsha(
      scriptShas['sliding-window-log'],
      1,               // number of KEYS
      redisKey,         // KEYS[1]
      maxRequests,      // ARGV[1]
      windowSizeMs,     // ARGV[2]
      nowMs,            // ARGV[3]
      uniqueRequestId   // ARGV[4]
    );

    // Lua returns: [allowed (0/1), remaining, retryAfterMs, currentCount]
    const [allowed, remaining, retryAfterMs] = result;

    // For the sliding window, the "reset" is when the oldest entry would
    // fall out of the window. As a useful approximation, report the end
    // of the current logical window.
    const resetAt = new Date(nowMs + windowSizeMs);

    return {
      allowed: allowed === 1,
      remaining: Number(remaining),
      retryAfter: Number(retryAfterMs),
      resetAt,
      limit: maxRequests,
    };
  }
}

module.exports = SlidingWindowLogLimiter;
