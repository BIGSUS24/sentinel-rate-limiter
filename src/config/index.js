/**
 * @module config
 * @description Central configuration module for the Sentinel application.
 * Loads environment variables from .env and provides typed, validated config values.
 */

require('dotenv').config();

const config = {
  /** @type {string} Current Node environment */
  nodeEnv: process.env.NODE_ENV || 'development',

  /** @type {number} Server port */
  port: parseInt(process.env.PORT, 10) || 3000,

  /** @type {boolean} Whether running in development mode */
  isDev: (process.env.NODE_ENV || 'development') === 'development',

  /** @type {boolean} Whether running in production mode */
  isProd: process.env.NODE_ENV === 'production',

  /** @type {boolean} Whether running in test mode */
  isTest: process.env.NODE_ENV === 'test',

  /** Database configuration */
  db: {
    /** @type {string} PostgreSQL connection string */
    connectionString:
      process.env.DATABASE_URL || 'postgresql://sentinel:sentinel@localhost:5432/sentinel',
    /** Connection pool settings */
    pool: {
      /** @type {number} Minimum pool connections */
      min: 2,
      /** @type {number} Maximum pool connections */
      max: 10,
      /** @type {number} Idle timeout in milliseconds */
      idleTimeoutMillis: 30000,
      /** @type {number} Connection timeout in milliseconds */
      connectionTimeoutMillis: 5000,
    },
  },

  /** Redis configuration */
  redis: {
    /** @type {string} Redis connection URL */
    url: process.env.REDIS_URL || 'redis://localhost:6379',
    /** @type {number} Max retries per Redis request */
    maxRetriesPerRequest: 3,
    /** @type {number} Base delay between retries in milliseconds */
    retryDelayMs: 1000,
  },

  /** JWT authentication configuration */
  jwt: {
    /** @type {string} JWT signing secret */
    secret: process.env.JWT_SECRET || 'dev-secret-change-in-production',
    /** @type {string} Access token expiration (e.g. '15m') */
    expiresIn: process.env.JWT_EXPIRES_IN || '15m',
    /** @type {string} Refresh token expiration (e.g. '7d') */
    refreshExpiresIn: process.env.JWT_REFRESH_EXPIRES_IN || '7d',
  },

  /** Default rate limiting configuration */
  rateLimit: {
    /** @type {number} Default maximum requests per window */
    defaultMax: parseInt(process.env.RATE_LIMIT_DEFAULT_MAX, 10) || 100,
    /** @type {number} Default window size in milliseconds */
    defaultWindowMs: parseInt(process.env.RATE_LIMIT_DEFAULT_WINDOW_MS, 10) || 60000,
  },

  /** Logging configuration */
  logging: {
    /** @type {string} Winston log level */
    level: process.env.LOG_LEVEL || 'debug',
  },
};

module.exports = config;
