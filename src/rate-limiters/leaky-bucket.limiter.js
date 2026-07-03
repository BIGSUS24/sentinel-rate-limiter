'use strict';

const BaseLimiter = require('./base.limiter');
const { redis, scriptShas } = require('../config/redis');
const logger = require('../config/logger');

/**
 * @module LeakyBucketLimiter
 * @description Leaky bucket rate limiter implementation (queue model).
 *
 * Requests fill a fixed-size queue. The queue "leaks" (drains) at a
 * constant rate (leakRate requests/second). If the queue is full when
 * a new request arrives, the request is rejected.
 *
 * Unlike the token bucket which allows bursts, the leaky bucket
 * enforces a smooth, constant output rate. The burstCapacity determines
 * the maximum queue depth – how many requests can be buffered before
 * rejection.
 *
 * State is stored in a Redis hash and the queue is lazily drained on
 * each invocation based on elapsed time.
 *
 * Redis key pattern: rl:lb:{key}  (hash with fields: queue_size, last_leak)
 * Uses: src/lua/leaky-bucket.lua
 */
class LeakyBucketLimiter extends BaseLimiter {
  constructor() {
    super('leaky-bucket');
  }

  /**
   * Attempt to consume a rate limit token using the leaky bucket algorithm.
   *
   * @param {string} key - The rate limit key
   * @param {Object} config - Rate limit configuration
   * @param {number} config.burstCapacity - Maximum queue size (bucket capacity)
   * @param {number} config.refillRate - Leak rate in requests per second
   * @param {number} [config.maxRequests] - Used as the reported limit (falls back to burstCapacity)
   * @returns {Promise<{allowed: boolean, remaining: number, retryAfter: number, resetAt: Date, limit: number}>}
   */
  async consume(key, config) {
    const { burstCapacity, refillRate, maxRequests } = config;
    const nowMs = Date.now();

    const redisKey = `rl:lb:${key}`;

    logger.debug('LeakyBucketLimiter.consume()', {
      key,
      redisKey,
      burstCapacity,
      refillRate,
      nowMs,
    });

    const result = await redis.evalsha(
      scriptShas['leaky-bucket'],
      1,             // number of KEYS
      redisKey,      // KEYS[1]
      burstCapacity, // ARGV[1] – capacity (max queue size)
      refillRate,    // ARGV[2] – leak rate (requests/sec)
      nowMs          // ARGV[3] – current time ms
    );

    // Lua returns: [allowed (0/1), remaining, retryAfterMs]
    const [allowed, remaining, retryAfterMs] = result;

    // For leaky bucket, "reset" is the time to fully drain the queue from full
    const fullDrainMs = Math.ceil((burstCapacity / refillRate) * 1000);
    const resetAt = new Date(nowMs + fullDrainMs);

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

module.exports = LeakyBucketLimiter;
