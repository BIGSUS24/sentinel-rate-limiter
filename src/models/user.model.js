'use strict';

/**
 * @module models/user.model
 * @description Data-access layer for the `users` table.
 *
 * All methods use parameterized queries to prevent SQL injection.
 * Returns plain JavaScript objects — never raw pg Result wrappers.
 */

const { pool } = require('../config/database');

class User {
  // ---------------------------------------------------------------------------
  // Create
  // ---------------------------------------------------------------------------

  /**
   * Insert a new user into the database.
   *
   * @param {Object} params
   * @param {string} params.email       - Unique email address.
   * @param {string} params.passwordHash - Pre-hashed password (bcrypt).
   * @param {string} params.name        - Display name.
   * @param {string} [params.role='developer'] - 'developer' or 'admin'.
   * @returns {Promise<Object>} The created user row.
   */
  static async create({ email, passwordHash, name, role = 'developer' }) {
    const { rows } = await pool.query(
      `INSERT INTO users (email, password_hash, name, role)
       VALUES ($1, $2, $3, $4)
       RETURNING id, email, name, role, is_active, created_at, updated_at`,
      [email, passwordHash, name, role]
    );
    return rows[0];
  }

  // ---------------------------------------------------------------------------
  // Finders
  // ---------------------------------------------------------------------------

  /**
   * Find a user by their email address.
   *
   * @param {string} email
   * @returns {Promise<Object|null>} User row (including password_hash) or null.
   */
  static async findByEmail(email) {
    const { rows } = await pool.query(
      `SELECT id, email, password_hash, name, role, is_active, created_at, updated_at
       FROM users
       WHERE email = $1`,
      [email]
    );
    return rows[0] || null;
  }

  /**
   * Find a user by their primary key.
   *
   * @param {string} id - UUID of the user.
   * @returns {Promise<Object|null>} User row (excluding password_hash) or null.
   */
  static async findById(id) {
    const { rows } = await pool.query(
      `SELECT id, email, name, role, is_active, created_at, updated_at
       FROM users
       WHERE id = $1`,
      [id]
    );
    return rows[0] || null;
  }

  // ---------------------------------------------------------------------------
  // Updates
  // ---------------------------------------------------------------------------

  /**
   * Touch the user's `updated_at` timestamp to track last login.
   *
   * @param {string} id - UUID of the user.
   * @returns {Promise<void>}
   */
  static async updateLastLogin(id) {
    await pool.query(
      `UPDATE users SET updated_at = NOW() WHERE id = $1`,
      [id]
    );
  }

  /**
   * Partially update a user record.
   *
   * Only the supplied fields are updated; all others remain unchanged.
   * Allowed fields: name, email, role, is_active, password_hash.
   *
   * @param {string} id     - UUID of the user.
   * @param {Object} fields - Key/value pairs to update.
   * @returns {Promise<Object>} The updated user row.
   * @throws {Error} If no valid fields are provided.
   */
  static async update(id, fields) {
    const allowedFields = {
      name: 'name',
      email: 'email',
      role: 'role',
      is_active: 'is_active',
      isActive: 'is_active',
      password_hash: 'password_hash',
      passwordHash: 'password_hash',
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
      `UPDATE users
       SET ${setClauses.join(', ')}
       WHERE id = $${paramIndex}
       RETURNING id, email, name, role, is_active, created_at, updated_at`,
      values
    );

    return rows[0] || null;
  }
}

module.exports = User;
