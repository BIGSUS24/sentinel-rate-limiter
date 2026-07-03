'use strict';

const BaseLimiter = require('./base.limiter');
const { redis, scriptShas } = require('../config/redis');
const logger = require('../config/logger');

/**
 * @module FixedWindowLimiter
 * @description Fixed window rate limiter implementation.
 *
 * Divides time into discrete, non-overlapping windows of a fixed size.
 * Each window has its own counter. When the counter exceeds the limit,
 * requests are rejected until the next window starts.
 *
 * Pros: Simple, low memory (single key per window).
 * Cons: Susceptible to burst traffic at window boundaries.
 *
 * Redis key pattern: rl:fw:{key}:{windowId}
 * Uses: src/lua/fixed-window.lua
 */
class FixedWindowLimiter extends BaseLimiter {
  constructor() {
    super('fixed-window');
  }

  /**
   * Attempt to consume a rate limit token using the fixed window algorithm.
   *
   * @param {string} key - The rate limit key (e.g. API key ID, user ID, IP address)
   * @param {Object} config - Rate limit configuration
   * @param {number} config.maxRequests - Maximum requests allowed per window
   * @param {number} config.windowSizeMs - Window size in milliseconds
   * @returns {Promise<{allowed: boolean, remaining: number, retryAfter: number, resetAt: Date, limit: number}>}
   */
  async consume(key, config) {
    const { maxRequests, windowSizeMs } = config;
    const nowMs = Date.now();

    // Compute the window ID: floor(now / windowSize) gives a unique integer per window
    const windowId = Math.floor(nowMs / windowSizeMs);
    const redisKey = `rl:fw:${key}:${windowId}`;

    logger.debug('FixedWindowLimiter.consume()', {
      key,
      windowId,
      redisKey,
      maxRequests,
      windowSizeMs,
    });

    const result = await redis.evalsha(
      scriptShas['fixed-window'],
      1,           // number of KEYS
      redisKey,    // KEYS[1]
      maxRequests, // ARGV[1]
      windowSizeMs // ARGV[2]
    );

    // Lua returns: [allowed (0/1), remaining, retryAfterMs, currentCount]
    const [allowed, remaining, retryAfterMs] = result;

    // The window resets at the start of the next window
    const resetAt = new Date((windowId + 1) * windowSizeMs);

    return {
      allowed: allowed === 1,
      remaining: Number(remaining),
      retryAfter: Number(retryAfterMs),
      resetAt,
      limit: maxRequests,
    };
  }
}

module.exports = FixedWindowLimiter;
