'use strict';

/**
 * @module BaseLimiter
 * @description Abstract base class for all rate limiter algorithms.
 * Every concrete limiter must extend this class and implement the consume() method.
 *
 * The consume() method is the single entry point for rate limit checks.
 * It runs an atomic Lua script against Redis and returns a standardised
 * result object that the middleware layer can use to set response headers
 * and decide whether to allow or reject the request.
 */

class BaseLimiter {
  /**
   * Create a new BaseLimiter instance.
   * @param {string} name - Human-readable algorithm name (e.g. 'fixed-window')
   */
  constructor(name) {
    if (new.target === BaseLimiter) {
      throw new Error('BaseLimiter is abstract and cannot be instantiated directly');
    }
    /** @type {string} */
    this.name = name;
  }

  /**
   * Attempt to consume a rate limit token for the given key.
   *
   * Subclasses MUST override this method with their algorithm-specific logic.
   *
   * @param {string} key - The rate limit key (usually derived from the API key ID or IP)
   * @param {Object} config - Rate limit configuration for this key
   * @param {number} config.maxRequests - Maximum requests allowed per window
   * @param {number} config.windowSizeMs - Window size in milliseconds (used by window-based algorithms)
   * @param {number} config.burstCapacity - Maximum burst capacity (used by token/leaky bucket algorithms)
   * @param {number} config.refillRate - Token refill / leak rate in tokens per second
   * @returns {Promise<RateLimitResult>} The result of the rate limit check
   *
   * @typedef {Object} RateLimitResult
   * @property {boolean} allowed - Whether the request is allowed
   * @property {number} remaining - Number of remaining requests/tokens in the current window/bucket
   * @property {number} retryAfter - Milliseconds until the client should retry (0 if allowed)
   * @property {Date} resetAt - When the current window/bucket resets
   * @property {number} limit - The maximum number of requests configured
   */
  async consume(key, config) {
    throw new Error(`consume() must be implemented by subclass '${this.name}'`);
  }
}

module.exports = BaseLimiter;
