'use strict';

const { success } = require('../utils/apiResponse');
const { pool } = require('../config/database');
const { redis } = require('../config/redis');
const logger = require('../config/logger');
const packageJson = require('../../package.json');

/**
 * @fileoverview System health checks for monitoring, load balancers, and orchestrators.
 * @module controllers/health
 */

/**
 * Basic liveness check. Checks if the process is up and running.
 *
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 * @returns {void}
 */
function health(req, res) {
  success(res, {
    status: 'ok',
    uptimeSeconds: Math.floor(process.uptime()),
    timestamp: new Date().toISOString(),
    version: packageJson.version,
  });
}

/**
 * Readiness check. Verifies connectivity to Redis and PostgreSQL.
 * Returns 503 if either downstream service is unreachable.
 *
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 * @returns {Promise<void>}
 */
async function ready(req, res) {
  const status = {
    postgres: 'down',
    redis: 'down',
  };

  let hasError = false;

  // 1. Check PostgreSQL pool connectivity
  try {
    const result = await pool.query('SELECT 1 AS ok');
    if (result.rows[0].ok === 1) {
      status.postgres = 'up';
    }
  } catch (err) {
    status.postgres = 'down';
    hasError = true;
    logger.error('PostgreSQL health check failed', { error: err.message });
  }

  // 2. Check Redis client connectivity
  try {
    const pingResult = await redis.ping();
    if (pingResult === 'PONG') {
      status.redis = 'up';
    }
  } catch (err) {
    status.redis = 'down';
    hasError = true;
    logger.error('Redis health check failed', { error: err.message });
  }

  if (hasError) {
    return res.status(503).json({
      success: false,
      error: {
        code: 'SERVICE_UNAVAILABLE',
        message: 'One or more critical backing services are unavailable',
        details: status,
      },
      timestamp: new Date().toISOString(),
    });
  }

  success(res, {
    status: 'ready',
    services: status,
  });
}

module.exports = {
  health,
  ready,
};
