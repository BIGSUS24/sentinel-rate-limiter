/**
 * @module database
 * @description PostgreSQL connection pool and migration runner for the Sentinel application.
 * Uses pg.Pool with config from src/config/index.js. Migrations are tracked in a
 * _migrations table and executed transactionally in filename order.
 */

const { Pool } = require('pg');
const fs = require('fs');
const path = require('path');
const config = require('./index');
const logger = require('./logger');

const pool = new Pool({
  connectionString: config.db.connectionString,
  min: config.db.pool.min,
  max: config.db.pool.max,
  idleTimeoutMillis: config.db.pool.idleTimeoutMillis,
  connectionTimeoutMillis: config.db.pool.connectionTimeoutMillis,
});

pool.on('error', (err) => {
  logger.error('Unexpected PostgreSQL pool error', { error: err.message });
});

pool.on('connect', () => {
  logger.debug('New PostgreSQL client connected');
});

/**
 * Test the database connection by executing a simple query.
 * Throws if the connection cannot be established.
 * @returns {Promise<void>}
 * @throws {Error} If the database is unreachable
 */
async function connectDB() {
  try {
    const client = await pool.connect();
    const result = await client.query('SELECT NOW()');
    client.release();
    logger.info('PostgreSQL connected', { time: result.rows[0].now });
  } catch (error) {
    logger.error('Failed to connect to PostgreSQL', { error: error.message });
    throw error;
  }
}

/**
 * Run all pending SQL migration files from src/db/migrations/ in alphabetical order.
 * Each migration runs inside a transaction. Already-executed migrations (tracked in
 * the _migrations table) are skipped.
 * @returns {Promise<void>}
 * @throws {Error} If any migration fails (rolls back that migration only)
 */
async function runMigrations() {
  const migrationsDir = path.join(__dirname, '..', 'db', 'migrations');

  try {
    // Create migrations tracking table if not exists
    await pool.query(`
      CREATE TABLE IF NOT EXISTS _migrations (
        id SERIAL PRIMARY KEY,
        filename VARCHAR(255) UNIQUE NOT NULL,
        executed_at TIMESTAMPTZ DEFAULT NOW()
      )
    `);

    // Get already executed migrations
    const { rows: executed } = await pool.query(
      'SELECT filename FROM _migrations ORDER BY filename'
    );
    const executedSet = new Set(executed.map((r) => r.filename));

    // Read and sort migration files
    if (!fs.existsSync(migrationsDir)) {
      logger.warn('Migrations directory not found, skipping migrations');
      return;
    }

    const files = fs.readdirSync(migrationsDir)
      .filter((f) => f.endsWith('.sql'))
      .sort();

    let pending = 0;

    for (const file of files) {
      if (executedSet.has(file)) {
        logger.debug(`Migration already executed: ${file}`);
        continue;
      }

      const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf8');

      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        await client.query(sql);
        await client.query('INSERT INTO _migrations (filename) VALUES ($1)', [file]);
        await client.query('COMMIT');
        logger.info(`Migration executed: ${file}`);
        pending++;
      } catch (error) {
        await client.query('ROLLBACK');
        logger.error(`Migration failed: ${file}`, { error: error.message });
        throw error;
      } finally {
        client.release();
      }
    }

    logger.info(`All migrations completed (${pending} new, ${files.length - pending} skipped)`);
  } catch (error) {
    logger.error('Migration process failed', { error: error.message });
    throw error;
  }
}

module.exports = { pool, connectDB, runMigrations };
