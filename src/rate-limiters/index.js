'use strict';

/**
 * @module rate-limiters/index
 * @description Factory module for rate limiter algorithms.
 *
 * Provides a registry of all available rate limiting algorithms and
 * a factory function to retrieve a limiter instance by name. Each
 * algorithm is a singleton – a single instance is created at module
 * load time and reused for all requests.
 *
 * @example
 * const { getLimiter, ALGORITHMS } = require('./rate-limiters');
 *
 * // Get a specific limiter
 * const limiter = getLimiter('token-bucket');
 * const result = await limiter.consume(key, config);
 *
 * // List available algorithms
 * console.log(ALGORITHMS); // ['fixed-window', 'sliding-window-log', ...]
 */

const FixedWindowLimiter = require('./fixed-window.limiter');
const SlidingWindowLogLimiter = require('./sliding-window-log.limiter');
const SlidingWindowCounterLimiter = require('./sliding-window-counter.limiter');
const TokenBucketLimiter = require('./token-bucket.limiter');
const LeakyBucketLimiter = require('./leaky-bucket.limiter');

/**
 * Registry of algorithm name → limiter instance.
 * Each entry is a singleton created once at startup.
 * @type {Object.<string, import('./base.limiter')>}
 */
const limiters = {
  'fixed-window': new FixedWindowLimiter(),
  'sliding-window-log': new SlidingWindowLogLimiter(),
  'sliding-window-counter': new SlidingWindowCounterLimiter(),
  'token-bucket': new TokenBucketLimiter(),
  'leaky-bucket': new LeakyBucketLimiter(),
};

/**
 * Retrieve a rate limiter instance by algorithm name.
 *
 * @param {string} algorithmName - The name of the algorithm (e.g. 'fixed-window', 'token-bucket')
 * @returns {import('./base.limiter')} The limiter instance
 * @throws {Error} If the algorithm name is not recognised
 *
 * @example
 * const limiter = getLimiter('sliding-window-counter');
 * const result = await limiter.consume('user:123', {
 *   maxRequests: 100,
 *   windowSizeMs: 60000,
 * });
 */
function getLimiter(algorithmName) {
  const limiter = limiters[algorithmName];
  if (!limiter) {
    const available = Object.keys(limiters).join(', ');
    throw new Error(
      `Unknown rate limiting algorithm: '${algorithmName}'. Available algorithms: ${available}`
    );
  }
  return limiter;
}

/**
 * List of all supported algorithm names.
 * Useful for validation and documentation endpoints.
 * @type {string[]}
 */
const ALGORITHMS = Object.keys(limiters);

module.exports = { getLimiter, ALGORITHMS };
