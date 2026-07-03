'use strict';

/**
 * @fileoverview API key authentication middleware for the Sentinel gateway.
 * Authenticates requests via the `X-API-Key` header, validates the key against
 * a Redis cache (with DB fallback), and attaches rate-limit configuration
 * from the key's settings to the request.
 * @module middleware/apiKeyAuth
 */

const { redis } = require('../config/redis');
const { hashApiKey } = require('../utils/crypto');
const { UnauthorizedError } = require('../utils/errors');
const logger = require('../config/logger');
const ApiKey = require('../models/apiKey.model');

/**
 * Redis cache TTL for API key lookups, in seconds.
 * @constant {number}
 */
const API_KEY_CACHE_TTL = 300;

/**
 * Redis key prefix for cached API key data.
 * @constant {string}
 */
const CACHE_PREFIX = 'cache:apikey:';

/**
 * API key authentication middleware.
 * Extracts the API key from the `X-API-Key` header, hashes it, and looks it
 * up in Redis cache first, then falls back to the database. On success,
 * attaches the key's configuration to `req.apiKey`.
 *
 * Cache flow:
 *  1. Hash the raw API key with SHA-256
 *  2. Check Redis for `cache:apikey:{hash}`
 *  3. If cache miss, query the database via ApiKey.findByHash()
 *  4. If found and active, cache in Redis with 300s TTL
 *  5. Update `lastUsedAt` in the background (fire-and-forget)
 *
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 * @param {import('express').NextFunction} next
 * @returns {Promise<void>}
 */
async function apiKeyAuth(req, res, next) {
  try {
    const rawKey = req.headers['x-api-key'];
    if (!rawKey) {
      throw new UnauthorizedError('API key is required. Provide it via the X-API-Key header.');
    }

    const keyHash = hashApiKey(rawKey);
    const cacheKey = `${CACHE_PREFIX}${keyHash}`;

    // Step 1: Try Redis cache
    let apiKeyData = null;
    try {
      const cached = await redis.get(cacheKey);
      if (cached) {
        apiKeyData = JSON.parse(cached);
        logger.debug('API key resolved from cache', { keyHash: keyHash.substring(0, 12) });
      }
    } catch (cacheErr) {
      // Cache failure is non-fatal — fall through to DB lookup
      logger.warn('Redis cache read failed for API key lookup', {
        error: cacheErr.message,
        requestId: req.id,
      });
    }

    // Step 2: Cache miss — query database
    if (!apiKeyData) {
      const dbResult = await ApiKey.findByHash(keyHash);

      if (!dbResult) {
        throw new UnauthorizedError('Invalid API key');
      }

      apiKeyData = dbResult;

      // Cache the result (fire-and-forget)
      redis.set(cacheKey, JSON.stringify(apiKeyData), 'EX', API_KEY_CACHE_TTL).catch((cacheErr) => {
        logger.warn('Failed to cache API key data', {
          error: cacheErr.message,
          requestId: req.id,
        });
      });
    }

    // Step 3: Validate key status
    if (apiKeyData.is_active !== true) {
      throw new UnauthorizedError('API key is inactive or revoked');
    }

    // Step 4: Check expiration
    if (apiKeyData.expires_at && new Date(apiKeyData.expires_at) < new Date()) {
      // Invalidate cache for expired key
      redis.del(cacheKey).catch(() => {});
      throw new UnauthorizedError('API key has expired');
    }

    // Step 5: Attach API key data to request
    req.apiKey = {
      id: apiKeyData.id,
      userId: apiKeyData.user_id,
      name: apiKeyData.name,
      algorithm: apiKeyData.algorithm || 'token-bucket',
      maxRequests: apiKeyData.max_requests,
      windowSizeMs: apiKeyData.window_size_ms,
      burstCapacity: apiKeyData.burst_capacity,
      refillRate: apiKeyData.refill_rate,
      isActive: apiKeyData.is_active,
    };

    // Step 6: Update lastUsedAt in background (fire-and-forget)
    setImmediate(async () => {
      try {
        await ApiKey.updateLastUsed(apiKeyData.id);
      } catch (updateErr) {
        logger.warn('Failed to update API key lastUsedAt', {
          keyId: apiKeyData.id,
          error: updateErr.message,
        });
      }
    });

    next();
  } catch (err) {
    next(err);
  }
}

/**
 * Invalidate the Redis cache for a specific API key hash.
 * Call this when an API key is updated or revoked to ensure
 * stale data is not served from cache.
 *
 * @param {string} keyHash - SHA-256 hash of the raw API key
 * @returns {Promise<void>}
 */
async function invalidateApiKeyCache(keyHash) {
  const cacheKey = `${CACHE_PREFIX}${keyHash}`;
  try {
    await redis.del(cacheKey);
    logger.debug('Invalidated API key cache', { keyHash: keyHash.substring(0, 12) });
  } catch (err) {
    logger.warn('Failed to invalidate API key cache', { error: err.message });
  }
}

module.exports = {
  apiKeyAuth,
  invalidateApiKeyCache,
  API_KEY_CACHE_TTL,
};
