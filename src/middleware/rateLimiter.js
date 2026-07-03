'use strict';

/**
 * @fileoverview Rate limiting middleware for the Sentinel gateway.
 * Consumes a token from the configured rate limiter (based on the API key's
 * algorithm) and sets standard rate-limit response headers. If the limit is
 * exceeded, throws a RateLimitError; otherwise, continues to the next handler.
 * @module middleware/rateLimiter
 */

const { RateLimitError } = require('../utils/errors');
const logger = require('../config/logger');
const { getLimiter } = require('../rate-limiters');
const Analytics = require('../models/analytics.model');

/**
 * Create rate limiting middleware.
 *
 * This middleware expects `req.apiKey` to be set by the upstream `apiKeyAuth`
 * middleware. It reads the algorithm and rate-limit configuration from the
 * API key, resolves the appropriate rate limiter implementation, and calls
 * `consume()` to check whether the request is allowed.
 *
 * Response headers set on every request (allowed or denied):
 *  - `X-RateLimit-Limit`     — Maximum requests allowed in the window
 *  - `X-RateLimit-Remaining` — Remaining requests in the current window
 *  - `X-RateLimit-Reset`     — Unix timestamp (seconds) when the window resets
 *  - `X-RateLimit-Policy`    — The algorithm name used for rate limiting
 *
 * On denial:
 *  - `Retry-After` — Seconds until the client should retry
 *
 * @returns {import('express').RequestHandler} Express middleware function
 */
function rateLimiterMiddleware() {
  return async (req, res, next) => {
    try {
      // Verify apiKey is attached (set by apiKeyAuth middleware)
      if (!req.apiKey) {
        logger.warn('rateLimiter middleware called without req.apiKey', {
          requestId: req.id,
          path: req.originalUrl,
        });
        return next();
      }

      const { id: apiKeyId, algorithm, maxRequests, windowSizeMs, burstCapacity, refillRate } = req.apiKey;

      // Build the rate-limit config object
      const rateLimitConfig = {
        maxRequests: maxRequests,
        windowSizeMs: windowSizeMs,
        burstCapacity: burstCapacity,
        refillRate: refillRate,
      };

      const limiter = getLimiter(algorithm);

      // Consume a token
      const result = await limiter.consume(apiKeyId, rateLimitConfig);

      // Set rate-limit headers on every response (allowed or denied)
      const resetAtEpochSeconds = Math.ceil(new Date(result.resetAt).getTime() / 1000);
      res.setHeader('X-RateLimit-Limit', result.limit);
      res.setHeader('X-RateLimit-Remaining', Math.max(0, result.remaining));
      res.setHeader('X-RateLimit-Reset', resetAtEpochSeconds);
      res.setHeader('X-RateLimit-Policy', algorithm);

      if (!result.allowed) {
        // Denied — set Retry-After and throw
        const retryAfterSeconds = Math.ceil(result.retryAfter / 1000);
        res.setHeader('Retry-After', retryAfterSeconds);

        logger.info('Rate limit exceeded', {
          apiKeyId,
          algorithm,
          limit: result.limit,
          remaining: result.remaining,
          retryAfterMs: result.retryAfter,
          requestId: req.id,
          path: req.originalUrl,
          method: req.method,
        });

        // Log rate limit hit in background
        setImmediate(() => {
          try {
            Analytics.logRequest({
              apiKeyId,
              endpoint: req.originalUrl,
              method: req.method,
              statusCode: 429,
              responseTime: null,
              ipAddress: req.ip,
              rateLimited: true,
              algorithmUsed: algorithm,
              tokensRemaining: 0,
            });
          } catch (analyticsErr) {
            logger.warn('Failed to log rate-limit hit analytics', {
              error: analyticsErr.message,
              apiKeyId,
              requestId: req.id,
            });
          }
        });

        throw new RateLimitError(
          result.retryAfter,
          result.limit,
          result.remaining,
          result.resetAt
        );
      }

      // Allowed — log usage analytics in background (fire-and-forget)
      setImmediate(() => {
        try {
          Analytics.logRequest({
            apiKeyId,
            endpoint: req.originalUrl,
            method: req.method,
            statusCode: 200,
            responseTime: null,
            ipAddress: req.ip,
            rateLimited: false,
            algorithmUsed: algorithm,
            tokensRemaining: result.remaining,
          });
        } catch (analyticsErr) {
          logger.warn('Failed to log rate-limit analytics', {
            error: analyticsErr.message,
            apiKeyId,
            requestId: req.id,
          });
        }
      });

      next();
    } catch (err) {
      next(err);
    }
  };
}

module.exports = rateLimiterMiddleware;
