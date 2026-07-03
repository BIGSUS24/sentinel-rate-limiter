'use strict';

/**
 * @fileoverview API key management service for the Sentinel rate limiting gateway.
 * Handles key creation, listing, ownership verification, updates, revocation,
 * rotation, and validation with Redis caching for fast gateway lookups.
 * @module services/apiKey.service
 */

const logger = require('../config/logger');
const { redis } = require('../config/redis');
const ApiKeyModel = require('../models/apiKey.model');
const { generateApiKey, hashApiKey } = require('../utils/crypto');
const { NotFoundError, ForbiddenError, UnauthorizedError } = require('../utils/errors');

const CACHE_PREFIX = 'cache:apikey:';
const CACHE_TTL_SECONDS = 300;

class ApiKeyService {
  /**
   * Create a new API key for a user.
   * Generates a cryptographically random key, stores the SHA-256 hash in the database,
   * and returns the raw key. The raw key is ONLY available at creation time.
   *
   * @param {string} userId - UUID of the key owner
   * @param {Object} params - Key configuration
   * @param {string} params.name - Human-readable key name
   * @param {string} [params.algorithm='token-bucket'] - Rate limiting algorithm
   * @param {number} [params.maxRequests=100] - Max requests per window
   * @param {number} [params.windowSizeMs=60000] - Window size in milliseconds
   * @param {number} [params.burstCapacity=10] - Burst capacity for bucket algorithms
   * @param {number} [params.refillRate=1.67] - Token refill rate per second
   * @param {string} [params.expiresAt] - ISO 8601 expiration timestamp
   * @returns {Promise<{apiKey: Object, rawKey: string}>} Created key row and the raw key
   */
  async create(userId, { name, algorithm, maxRequests, windowSizeMs, burstCapacity, refillRate, expiresAt }) {
    const { raw: rawKey, prefix } = generateApiKey();
    const keyHash = hashApiKey(rawKey);

    const apiKey = await ApiKeyModel.create({
      userId,
      name,
      keyPrefix: prefix,
      keyHash,
      algorithm,
      maxRequests,
      windowSizeMs,
      burstCapacity,
      refillRate,
      expiresAt,
    });

    logger.info('API key created', { userId, keyId: apiKey.id, name, prefix });

    return { apiKey, rawKey };
  }

  /**
   * List API keys for a user with pagination.
   *
   * @param {string} userId - UUID of the key owner
   * @param {Object} params - Pagination parameters
   * @param {number} [params.page=1] - Page number (1-indexed)
   * @param {number} [params.limit=20] - Items per page
   * @returns {Promise<{data: Array, total: number}>} Paginated key list
   */
  async list(userId, { page = 1, limit = 20 }) {
    return ApiKeyModel.findByUserId(userId, { page, limit });
  }

  /**
   * Get a single API key by ID, verifying ownership.
   *
   * @param {string} userId - UUID of the requesting user
   * @param {string} id - UUID of the API key
   * @returns {Promise<Object>} API key record
   * @throws {NotFoundError} If the key does not exist
   * @throws {ForbiddenError} If the user does not own the key
   */
  async getById(userId, id) {
    const apiKey = await ApiKeyModel.findById(id);
    if (!apiKey) {
      throw new NotFoundError('API key not found');
    }

    if (apiKey.user_id !== userId) {
      throw new ForbiddenError('You do not have access to this API key');
    }

    return apiKey;
  }

  /**
   * Update an API key's configuration (rate limit params, name, etc.).
   * Invalidates the Redis cache for this key after update.
   *
   * @param {string} userId - UUID of the requesting user
   * @param {string} id - UUID of the API key
   * @param {Object} updates - Fields to update
   * @returns {Promise<Object>} Updated API key record
   * @throws {NotFoundError} If the key does not exist
   * @throws {ForbiddenError} If the user does not own the key
   */
  async update(userId, id, updates) {
    const apiKey = await this.getById(userId, id);

    const updatedKey = await ApiKeyModel.update(id, updates);

    // Invalidate cached entry so next gateway lookup picks up new config
    await this._invalidateCache(apiKey.key_hash);

    logger.info('API key updated', { userId, keyId: id, fields: Object.keys(updates) });

    return updatedKey;
  }

  /**
   * Revoke an API key, marking it inactive in the database.
   * Invalidates the Redis cache immediately so revocation takes effect instantly.
   *
   * @param {string} userId - UUID of the requesting user
   * @param {string} id - UUID of the API key
   * @returns {Promise<Object>} Revoked API key record
   * @throws {NotFoundError} If the key does not exist
   * @throws {ForbiddenError} If the user does not own the key
   */
  async revoke(userId, id) {
    const apiKey = await this.getById(userId, id);

    const revokedKey = await ApiKeyModel.revoke(id);

    await this._invalidateCache(apiKey.key_hash);

    logger.info('API key revoked', { userId, keyId: id });

    return revokedKey;
  }

  /**
   * Rotate an API key: generate a new raw key while keeping the same DB record.
   * The old key is immediately invalidated and a new hash is stored.
   *
   * @param {string} userId - UUID of the requesting user
   * @param {string} id - UUID of the API key
   * @returns {Promise<{apiKey: Object, rawKey: string}>} Updated key and new raw key
   * @throws {NotFoundError} If the key does not exist
   * @throws {ForbiddenError} If the user does not own the key
   */
  async rotate(userId, id) {
    const existingKey = await this.getById(userId, id);

    // Invalidate old cached entry
    await this._invalidateCache(existingKey.key_hash);

    // Generate new key material
    const { raw: rawKey, prefix } = generateApiKey();
    const keyHash = hashApiKey(rawKey);

    const updatedKey = await ApiKeyModel.update(id, {
      key_prefix: prefix,
      key_hash: keyHash,
    });

    logger.info('API key rotated', { userId, keyId: id, newPrefix: prefix });

    return { apiKey: updatedKey, rawKey };
  }

  /**
   * Validate a raw API key for gateway authentication.
   * First checks Redis cache, then falls back to database lookup.
   * Valid keys are cached in Redis for fast subsequent lookups.
   *
   * @param {string} rawKey - The raw API key string from the request header
   * @returns {Promise<Object>} API key record from the database
   * @throws {UnauthorizedError} If the key is invalid, revoked, or expired
   */
  async validateApiKey(rawKey) {
    const keyHash = hashApiKey(rawKey);
    const cacheKey = `${CACHE_PREFIX}${keyHash}`;

    // Check Redis cache first
    const cached = await redis.get(cacheKey);
    if (cached) {
      const apiKey = JSON.parse(cached);

      // Double-check expiration even on cached entries
      if (apiKey.expires_at && new Date(apiKey.expires_at) < new Date()) {
        await this._invalidateCache(keyHash);
        throw new UnauthorizedError('API key has expired');
      }

      if (!apiKey.is_active) {
        await this._invalidateCache(keyHash);
        throw new UnauthorizedError('API key has been revoked');
      }

      return apiKey;
    }

    // Cache miss — query the database
    const apiKey = await ApiKeyModel.findByHash(keyHash);
    if (!apiKey) {
      throw new UnauthorizedError('Invalid API key');
    }

    if (!apiKey.is_active) {
      throw new UnauthorizedError('API key has been revoked');
    }

    if (apiKey.expires_at && new Date(apiKey.expires_at) < new Date()) {
      throw new UnauthorizedError('API key has expired');
    }

    // Cache the valid key for fast gateway lookups
    await redis.set(cacheKey, JSON.stringify(apiKey), 'EX', CACHE_TTL_SECONDS);

    return apiKey;
  }

  /**
   * Remove a cached API key entry from Redis.
   *
   * @param {string} keyHash - SHA-256 hash of the API key
   * @returns {Promise<void>}
   * @private
   */
  async _invalidateCache(keyHash) {
    const cacheKey = `${CACHE_PREFIX}${keyHash}`;
    await redis.del(cacheKey);
    logger.debug('API key cache invalidated', { keyHash: keyHash.substring(0, 8) + '...' });
  }
}

module.exports = new ApiKeyService();
