'use strict';

const { success, created } = require('../utils/apiResponse');

/**
 * @fileoverview Gateway simulation controller.
 * Provides target endpoints for rate-limiting verification.
 * @module controllers/gateway
 */

/**
 * Simple low-overhead ping endpoint.
 *
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 * @returns {void}
 */
function ping(req, res) {
  success(res, { message: 'pong', timestamp: new Date().toISOString() });
}

/**
 * Simulate fetching a resource.
 *
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 * @returns {void}
 */
function getResource(req, res) {
  success(res, {
    id: 'res_983742',
    name: 'Sample Developer Sandbox Resource',
    status: 'active',
    environment: 'sandbox',
    createdAt: new Date().toISOString(),
  });
}

/**
 * Simulate resource creation.
 *
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 * @returns {void}
 */
function createResource(req, res) {
  created(res, {
    id: 'res_' + Math.floor(Math.random() * 1000000),
    name: req.body?.name || 'Untitled Resource',
    createdAt: new Date().toISOString(),
  });
}

/**
 * Simulate a slow downstream API endpoint with 2 seconds processing delay.
 * Useful for testing concurrency and request queuing.
 *
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 * @returns {Promise<void>}
 */
async function slowEndpoint(req, res) {
  const startTime = Date.now();
  
  // Wait 2000ms
  await new Promise((resolve) => setTimeout(resolve, 2000));
  
  success(res, {
    message: 'Processed after simulated backend delay',
    durationMs: Date.now() - startTime,
  });
}

/**
 * Simulate high-frequency request bursts.
 *
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 * @returns {void}
 */
function burstTest(req, res) {
  success(res, {
    message: 'Burst request allowed',
    requestId: req.id,
    timestamp: new Date().toISOString(),
  });
}

module.exports = {
  ping,
  getResource,
  createResource,
  slowEndpoint,
  burstTest,
};
