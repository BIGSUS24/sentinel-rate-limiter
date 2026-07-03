'use strict';

/**
 * @module models/apiKey.model
 * @description Data-access layer for the `api_keys` table.
 *
 * All methods use parameterized queries to prevent SQL injection.
 * Returns plain JavaScript objects — never raw pg Result wrappers.
 */

const { pool } = require('../config/database');

class ApiKey {
  // ---------------------------------------------------------------------------
  // Create
  // ---------------------------------------------------------------------------

  /**
   * Insert a new API key record.
   *
   * @param {Object}  params
   * @param {string}  params.userId       - Owning user UUID.
   * @param {string}  params.name         - Human-readable key name.
   * @param {string}  params.keyPrefix    - First 12 chars of the raw key (stored for display).
   * @param {string}  params.keyHash      - SHA-256 hex digest of the full raw key.
   * @param {string}  [params.algorithm='token-bucket'] - Rate-limiting algorithm.
   * @param {number}  [params.maxRequests=100]           - Requests allowed per window.
   * @param {number}  [params.windowSizeMs=60000]        - Window duration in milliseconds.
   * @param {number}  [params.burstCapacity=10]          - Max burst tokens.
   * @param {number}  [params.refillRate=1.67]           - Token refill rate per second.
   * @param {string|null} [params.expiresAt=null]        - Optional ISO expiration timestamp.
   * @returns {Promise<Object>} The created api_key row.
   */
  static async create({
    userId,
    name,
    keyPrefix,
    keyHash,
    algorithm = 'token-bucket',
    maxRequests = 100,
    windowSizeMs = 60000,
    burstCapacity = 10,
    refillRate = 1.67,
    expiresAt = null,
  }) {
    const { rows } = await pool.query(
      `INSERT INTO api_keys
         (user_id, name, key_prefix, key_hash, algorithm,
          max_requests, window_size_ms, burst_capacity, refill_rate, expires_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       RETURNING *`,
      [
        userId, name, keyPrefix, keyHash, algorithm,
        maxRequests, windowSizeMs, burstCapacity, refillRate, expiresAt,
      ]
    );
    return rows[0];
  }

  // ---------------------------------------------------------------------------
  // Finders
  // ---------------------------------------------------------------------------

  /**
   * Look up an API key by its SHA-256 hash.
   * Joins with users to return owner information in one round-trip.
   *
   * @param {string} keyHash - SHA-256 hex digest of the raw key.
   * @returns {Promise<Object|null>} API key row with nested user fields, or null.
   */
  static async findByHash(keyHash) {
    const { rows } = await pool.query(
      `SELECT
         ak.*,
         u.email   AS user_email,
         u.name    AS user_name,
         u.role    AS user_role,
         u.is_active AS user_is_active
       FROM api_keys ak
       JOIN users u ON u.id = ak.user_id
       WHERE ak.key_hash = $1`,
      [keyHash]
    );
    return rows[0] || null;
  }

  /**
   * List API keys belonging to a specific user, with pagination.
   *
   * @param {string} userId          - UUID of the owning user.
   * @param {Object} [options]
   * @param {number} [options.page=1]   - 1-based page number.
   * @param {number} [options.limit=20] - Results per page.
   * @returns {Promise<{ keys: Object[], total: number }>}
   */
  static async findByUserId(userId, { page = 1, limit = 20 } = {}) {
    const offset = (page - 1) * limit;

    const [keysResult, countResult] = await Promise.all([
      pool.query(
        `SELECT id, user_id, name, key_prefix, algorithm,
                max_requests, window_size_ms, burst_capacity, refill_rate,
                is_active, expires_at, last_used_at, created_at, updated_at
         FROM api_keys
         WHERE user_id = $1
         ORDER BY created_at DESC
         LIMIT $2 OFFSET $3`,
        [userId, limit, offset]
      ),
      pool.query(
        `SELECT COUNT(*)::int AS total FROM api_keys WHERE user_id = $1`,
        [userId]
      ),
    ]);

    return {
      keys: keysResult.rows,
      total: countResult.rows[0].total,
    };
  }

  /**
   * Find a single API key by its primary key.
   *
   * @param {string} id - UUID of the API key.
   * @returns {Promise<Object|null>} API key row or null.
   */
  static async findById(id) {
    const { rows } = await pool.query(
      `SELECT * FROM api_keys WHERE id = $1`,
      [id]
    );
    return rows[0] || null;
  }

  // ---------------------------------------------------------------------------
  // Updates
  // ---------------------------------------------------------------------------

  /**
   * Partially update an API key record.
   *
   * Only whitelisted fields may be modified. All others are silently ignored.
   *
   * @param {string} id     - UUID of the API key.
   * @param {Object} fields - Key/value pairs to update.
   * @returns {Promise<Object|null>} Updated API key row, or null if not found.
   * @throws {Error} If no valid fields are provided.
   */
  static async update(id, fields) {
    const allowedFields = {
      name: 'name',
      algorithm: 'algorithm',
      maxRequests: 'max_requests',
      max_requests: 'max_requests',
      windowSizeMs: 'window_size_ms',
      window_size_ms: 'window_size_ms',
      burstCapacity: 'burst_capacity',
      burst_capacity: 'burst_capacity',
      refillRate: 'refill_rate',
      refill_rate: 'refill_rate',
      isActive: 'is_active',
      is_active: 'is_active',
      expiresAt: 'expires_at',
      expires_at: 'expires_at',
    };

    const setClauses = [];
    const values = [];
    let paramIndex = 1;

    for (const [key, value] of Object.entries(fields)) {
      const column = allowedFields[key];
      if (!column) continue;
      setClauses.push(`${column} = $${paramIndex}`);
      values.push(value);
      paramIndex++;
    }

    if (setClauses.length === 0) {
      throw new Error('No valid fields provided for update');
    }

    // Always bump updated_at
    setClauses.push(`updated_at = NOW()`);
    values.push(id);

    const { rows } = await pool.query(
      `UPDATE api_keys
       SET ${setClauses.join(', ')}
       WHERE id = $${paramIndex}
       RETURNING *`,
      values
    );

    return rows[0] || null;
  }

  /**
   * Revoke an API key by setting is_active to false.
   *
   * @param {string} id - UUID of the API key.
   * @returns {Promise<Object|null>} The revoked API key row, or null if not found.
   */
  static async revoke(id) {
    const { rows } = await pool.query(
      `UPDATE api_keys
       SET is_active = false, updated_at = NOW()
       WHERE id = $1
       RETURNING *`,
      [id]
    );
    return rows[0] || null;
  }

  /**
   * Update the last_used_at timestamp to the current time.
   *
   * @param {string} id - UUID of the API key.
   * @returns {Promise<void>}
   */
  static async updateLastUsed(id) {
    await pool.query(
      `UPDATE api_keys SET last_used_at = NOW() WHERE id = $1`,
      [id]
    );
  }
}

module.exports = ApiKey;
