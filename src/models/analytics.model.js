'use strict';

/**
 * @module models/analytics.model
 * @description Data-access layer for the `usage_logs` table.
 *
 * Provides fire-and-forget request logging and aggregation queries
 * for dashboards and analytics endpoints.
 *
 * All read queries JOIN with api_keys to enforce ownership by user_id,
 * so callers only need to pass the authenticated user's ID.
 */

const { pool } = require('../config/database');
const logger = require('../config/logger');

class Analytics {
  // ---------------------------------------------------------------------------
  // Write
  // ---------------------------------------------------------------------------

  /**
   * Log an incoming API request.
   *
   * This is intentionally fire-and-forget: the INSERT runs asynchronously and
   * any errors are swallowed with a warning log. This ensures request logging
   * never blocks or fails the primary request flow.
   *
   * @param {Object}  params
   * @param {string}  params.apiKeyId        - UUID of the API key used.
   * @param {string}  [params.endpoint]      - The requested endpoint path.
   * @param {string}  [params.method]        - HTTP method (GET, POST, …).
   * @param {number}  [params.statusCode]    - HTTP response status code.
   * @param {number}  [params.responseTime]  - Response time in milliseconds.
   * @param {string}  [params.ipAddress]     - Client IP address (INET format).
   * @param {boolean} [params.rateLimited=false] - Whether the request was rate-limited.
   * @param {string}  [params.algorithmUsed] - Which algorithm evaluated the request.
   * @param {number}  [params.tokensRemaining] - Remaining tokens/requests after evaluation.
   * @returns {void}
   */
  static logRequest({
    apiKeyId,
    endpoint = null,
    method = null,
    statusCode = null,
    responseTime = null,
    ipAddress = null,
    rateLimited = false,
    algorithmUsed = null,
    tokensRemaining = null,
  }) {
    // Fire-and-forget — do NOT await
    pool
      .query(
        `INSERT INTO usage_logs
           (api_key_id, endpoint, method, status_code, response_time,
            ip_address, rate_limited, algorithm_used, tokens_remaining)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
        [
          apiKeyId, endpoint, method, statusCode, responseTime,
          ipAddress, rateLimited, algorithmUsed, tokensRemaining,
        ]
      )
      .catch((err) => {
        logger.warn('Failed to log request to usage_logs', {
          error: err.message,
          apiKeyId,
        });
      });
  }

  // ---------------------------------------------------------------------------
  // Read — Aggregate Stats
  // ---------------------------------------------------------------------------

  /**
   * Get aggregate usage statistics for all keys owned by a user.
   *
   * @param {string} userId              - UUID of the user.
   * @param {Object} [options]
   * @param {string} [options.startDate] - ISO date string lower bound (inclusive).
   * @param {string} [options.endDate]   - ISO date string upper bound (inclusive).
   * @returns {Promise<{ totalRequests: number, rateLimitedRequests: number, avgResponseTime: number, uniqueEndpoints: number }>}
   */
  static async getUsageStats(userId, { startDate, endDate } = {}) {
    const conditions = ['ak.user_id = $1'];
    const values = [userId];
    let paramIndex = 2;

    if (startDate) {
      conditions.push(`ul.created_at >= $${paramIndex}`);
      values.push(startDate);
      paramIndex++;
    }
    if (endDate) {
      conditions.push(`ul.created_at <= $${paramIndex}`);
      values.push(endDate);
      paramIndex++;
    }

    const whereClause = conditions.join(' AND ');

    const { rows } = await pool.query(
      `SELECT
         COUNT(*)::int                                    AS "totalRequests",
         COUNT(*) FILTER (WHERE ul.rate_limited)::int     AS "rateLimitedRequests",
         COALESCE(ROUND(AVG(ul.response_time)), 0)::int   AS "avgResponseTime",
         COUNT(DISTINCT ul.endpoint)::int                 AS "uniqueEndpoints"
       FROM usage_logs ul
       JOIN api_keys ak ON ak.id = ul.api_key_id
       WHERE ${whereClause}`,
      values
    );

    return rows[0];
  }

  /**
   * Get aggregate usage statistics for a single API key.
   *
   * @param {string} apiKeyId            - UUID of the API key.
   * @param {Object} [options]
   * @param {string} [options.startDate] - ISO date string lower bound (inclusive).
   * @param {string} [options.endDate]   - ISO date string upper bound (inclusive).
   * @returns {Promise<{ totalRequests: number, rateLimitedRequests: number, avgResponseTime: number, uniqueEndpoints: number }>}
   */
  static async getKeyUsageStats(apiKeyId, { startDate, endDate } = {}) {
    const conditions = ['ul.api_key_id = $1'];
    const values = [apiKeyId];
    let paramIndex = 2;

    if (startDate) {
      conditions.push(`ul.created_at >= $${paramIndex}`);
      values.push(startDate);
      paramIndex++;
    }
    if (endDate) {
      conditions.push(`ul.created_at <= $${paramIndex}`);
      values.push(endDate);
      paramIndex++;
    }

    const whereClause = conditions.join(' AND ');

    const { rows } = await pool.query(
      `SELECT
         COUNT(*)::int                                    AS "totalRequests",
         COUNT(*) FILTER (WHERE ul.rate_limited)::int     AS "rateLimitedRequests",
         COALESCE(ROUND(AVG(ul.response_time)), 0)::int   AS "avgResponseTime",
         COUNT(DISTINCT ul.endpoint)::int                 AS "uniqueEndpoints"
       FROM usage_logs ul
       WHERE ${whereClause}`,
      values
    );

    return rows[0];
  }

  // ---------------------------------------------------------------------------
  // Read — Top Endpoints
  // ---------------------------------------------------------------------------

  /**
   * Return the most-hit endpoints for a user, ranked by total request count.
   *
   * @param {string} userId               - UUID of the user.
   * @param {Object} [options]
   * @param {number} [options.limit=10]   - Max rows to return.
   * @param {string} [options.startDate]  - ISO date lower bound (inclusive).
   * @param {string} [options.endDate]    - ISO date upper bound (inclusive).
   * @returns {Promise<Array<{ endpoint: string, method: string, count: number, rateLimitedCount: number }>>}
   */
  static async getTopEndpoints(userId, { limit = 10, startDate, endDate } = {}) {
    const conditions = ['ak.user_id = $1'];
    const values = [userId];
    let paramIndex = 2;

    if (startDate) {
      conditions.push(`ul.created_at >= $${paramIndex}`);
      values.push(startDate);
      paramIndex++;
    }
    if (endDate) {
      conditions.push(`ul.created_at <= $${paramIndex}`);
      values.push(endDate);
      paramIndex++;
    }

    const whereClause = conditions.join(' AND ');

    values.push(limit);
    const limitParam = `$${paramIndex}`;

    const { rows } = await pool.query(
      `SELECT
         ul.endpoint,
         ul.method,
         COUNT(*)::int                                     AS "count",
         COUNT(*) FILTER (WHERE ul.rate_limited)::int      AS "rateLimitedCount"
       FROM usage_logs ul
       JOIN api_keys ak ON ak.id = ul.api_key_id
       WHERE ${whereClause}
       GROUP BY ul.endpoint, ul.method
       ORDER BY "count" DESC
       LIMIT ${limitParam}`,
      values
    );

    return rows;
  }

  // ---------------------------------------------------------------------------
  // Read — Rate-Limit Hits (paginated)
  // ---------------------------------------------------------------------------

  /**
   * Paginated list of rate-limited requests for a user.
   *
   * @param {string} userId                - UUID of the user.
   * @param {Object} [options]
   * @param {number} [options.page=1]      - 1-based page number.
   * @param {number} [options.limit=20]    - Results per page.
   * @param {string} [options.startDate]   - ISO date lower bound (inclusive).
   * @param {string} [options.endDate]     - ISO date upper bound (inclusive).
   * @returns {Promise<{ hits: Object[], total: number, page: number, limit: number }>}
   */
  static async getRateLimitHits(userId, { page = 1, limit = 20, startDate, endDate } = {}) {
    const offset = (page - 1) * limit;

    const conditions = ['ak.user_id = $1', 'ul.rate_limited = true'];
    const values = [userId];
    let paramIndex = 2;

    if (startDate) {
      conditions.push(`ul.created_at >= $${paramIndex}`);
      values.push(startDate);
      paramIndex++;
    }
    if (endDate) {
      conditions.push(`ul.created_at <= $${paramIndex}`);
      values.push(endDate);
      paramIndex++;
    }

    const whereClause = conditions.join(' AND ');

    // Clone values for count query (before adding LIMIT/OFFSET params)
    const countValues = [...values];

    values.push(limit);
    const limitParam = `$${paramIndex}`;
    paramIndex++;

    values.push(offset);
    const offsetParam = `$${paramIndex}`;

    const [hitsResult, countResult] = await Promise.all([
      pool.query(
        `SELECT
           ul.id, ul.api_key_id, ul.endpoint, ul.method,
           ul.status_code, ul.response_time, ul.ip_address,
           ul.algorithm_used, ul.tokens_remaining, ul.created_at,
           ak.name AS key_name, ak.key_prefix
         FROM usage_logs ul
         JOIN api_keys ak ON ak.id = ul.api_key_id
         WHERE ${whereClause}
         ORDER BY ul.created_at DESC
         LIMIT ${limitParam} OFFSET ${offsetParam}`,
        values
      ),
      pool.query(
        `SELECT COUNT(*)::int AS total
         FROM usage_logs ul
         JOIN api_keys ak ON ak.id = ul.api_key_id
         WHERE ${whereClause}`,
        countValues
      ),
    ]);

    return {
      hits: hitsResult.rows,
      total: countResult.rows[0].total,
      page,
      limit,
    };
  }
}

module.exports = Analytics;
