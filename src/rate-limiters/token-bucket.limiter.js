'use strict';

const BaseLimiter = require('./base.limiter');
const { redis, scriptShas } = require('../config/redis');
const logger = require('../config/logger');

/**
 * @module TokenBucketLimiter
 * @description Token bucket rate limiter implementation.
 *
 * The bucket starts full (at burstCapacity). Tokens are consumed on each
 * request and refilled at a constant rate (refillRate tokens/second).
 * This naturally allows short bursts up to the bucket capacity while
 * enforcing a sustained average rate.
 *
 * State is stored in a Redis hash and tokens are lazily refilled each
 * time the script runs (no background process needed).
 *
 * Redis key pattern: rl:tb:{key}  (hash with fields: tokens, last_refill)
 * Uses: src/lua/token-bucket.lua
 */
class TokenBucketLimiter extends BaseLimiter {
  constructor() {
    super('token-bucket');
  }

  /**
   * Attempt to consume a rate limit token using the token bucket algorithm.
   *
   * @param {string} key - The rate limit key
   * @param {Object} config - Rate limit configuration
   * @param {number} config.burstCapacity - Maximum bucket size (burst capacity)
   * @param {number} config.refillRate - Tokens added per second
   * @param {number} [config.maxRequests] - Used as the reported limit (falls back to burstCapacity)
   * @returns {Promise<{allowed: boolean, remaining: number, retryAfter: number, resetAt: Date, limit: number}>}
   */
  async consume(key, config) {
    const { burstCapacity, refillRate, maxRequests } = config;
    const nowMs = Date.now();
    const requested = 1; // Each request consumes 1 token

    const redisKey = `rl:tb:${key}`;

    logger.debug('TokenBucketLimiter.consume()', {
      key,
      redisKey,
      burstCapacity,
      refillRate,
      nowMs,
    });

    const result = await redis.evalsha(
      scriptShas['token-bucket'],
      1,             // number of KEYS
      redisKey,      // KEYS[1]
      burstCapacity, // ARGV[1] – capacity
      refillRate,    // ARGV[2] – refill rate (tokens/sec)
      nowMs,         // ARGV[3] – current time ms
      requested      // ARGV[4] – tokens to consume
    );

    // Lua returns: [allowed (0/1), remaining, retryAfterMs]
    const [allowed, remaining, retryAfterMs] = result;

    // For token bucket, "reset" is the time to fully refill from empty
    const fullRefillMs = Math.ceil((burstCapacity / refillRate) * 1000);
    const resetAt = new Date(nowMs + fullRefillMs);

    // Report limit as maxRequests if provided, otherwise burstCapacity
    const limit = maxRequests || burstCapacity;

    return {
      allowed: allowed === 1,
      remaining: Number(remaining),
      retryAfter: Number(retryAfterMs),
      resetAt,
      limit,
    };
  }
}

module.exports = TokenBucketLimiter;
