'use strict';

/**
 * @module db/migrate
 * @description Standalone migration runner for Sentinel.
 * Run via: `npm run migrate` or `node src/db/migrate.js`
 *
 * Connects to PostgreSQL, executes all pending SQL migrations in order,
 * and exits with code 0 on success or 1 on failure.
 */

require('dotenv').config();
const { connectDB, runMigrations, pool } = require('../config/database');
const logger = require('../config/logger');

/**
 * Main entry point for running database migrations.
 * @returns {Promise<void>}
 */
async function main() {
  try {
    await connectDB();
    await runMigrations();
    logger.info('Migrations completed successfully');
    process.exit(0);
  } catch (error) {
    logger.error('Migration failed', { error: error.message, stack: error.stack });
    process.exit(1);
  }
}

main();
