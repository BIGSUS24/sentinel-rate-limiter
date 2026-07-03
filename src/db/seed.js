'use strict';

/**
 * @module db/seed
 * @description Seeds the database with demo data for development and testing.
 * Run via: `npm run seed` or `node src/db/seed.js`
 *
 * Creates:
 *   - A demo admin user (admin@sentinel.dev / admin123)
 *   - One API key per supported rate-limiting algorithm
 *
 * Safe to re-run: uses ON CONFLICT DO NOTHING to avoid duplicates.
 */

require('dotenv').config();
const bcrypt = require('bcryptjs');
const { v4: uuidv4 } = require('uuid');
const crypto = require('crypto');
const { connectDB, runMigrations, pool } = require('../config/database');
const logger = require('../config/logger');

/** All supported rate-limiting algorithms */
const ALGORITHMS = [
  'fixed-window',
  'sliding-window-log',
  'sliding-window-counter',
  'token-bucket',
  'leaky-bucket',
];

/**
 * Seed the database with demo users and API keys.
 * @returns {Promise<void>}
 */
async function seed() {
  try {
    await connectDB();
    await runMigrations();

    // --- Demo admin user ---------------------------------------------------
    const passwordHash = await bcrypt.hash('admin123', 12);
    const userId = uuidv4();

    await pool.query(
      `INSERT INTO users (id, email, password_hash, name, role)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (email) DO NOTHING`,
      [userId, 'admin@sentinel.dev', passwordHash, 'Admin User', 'admin']
    );

    logger.info('Demo user created: admin@sentinel.dev / admin123');

    // --- Demo API keys (one per algorithm) ---------------------------------
    for (const algorithm of ALGORITHMS) {
      const rawKey = `sntnl_${crypto.randomBytes(32).toString('hex')}`;
      const keyPrefix = rawKey.substring(0, 12);
      const keyHash = crypto.createHash('sha256').update(rawKey).digest('hex');

      await pool.query(
        `INSERT INTO api_keys
           (user_id, name, key_prefix, key_hash, algorithm,
            max_requests, window_size_ms, burst_capacity, refill_rate)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
         ON CONFLICT (key_hash) DO NOTHING`,
        [userId, `Demo ${algorithm}`, keyPrefix, keyHash, algorithm, 100, 60000, 20, 1.67]
      );

      logger.info(`Demo API key (${algorithm}): ${rawKey}`);
    }

    logger.info('Seed completed successfully');
    process.exit(0);
  } catch (error) {
    logger.error('Seed failed', { error: error.message, stack: error.stack });
    process.exit(1);
  }
}

seed();
