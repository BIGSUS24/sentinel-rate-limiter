'use strict';

/**
 * @fileoverview CORS middleware configuration for the Sentinel API.
 * In development, all origins are allowed. In production, origins
 * are restricted to a comma-separated list from the ALLOWED_ORIGINS env var.
 * @module middleware/cors
 */

const cors = require('cors');
const config = require('../config');

/**
 * Create and return the CORS middleware with environment-aware origin settings.
 *
 * Exposed headers include rate-limit headers so browser-based clients
 * can read them from the response.
 *
 * @returns {import('express').RequestHandler} CORS middleware
 */
function corsMiddleware() {
  const origin = config.isDev
    ? '*'
    : (process.env.ALLOWED_ORIGINS
      ? process.env.ALLOWED_ORIGINS.split(',').map(o => o.trim())
      : false);

  return cors({
    origin,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: [
      'Content-Type',
      'Authorization',
      'X-API-Key',
      'X-Request-ID',
    ],
    exposedHeaders: [
      'X-RateLimit-Limit',
      'X-RateLimit-Remaining',
      'X-RateLimit-Reset',
      'X-RateLimit-Policy',
      'Retry-After',
      'X-Request-ID',
    ],
    maxAge: 86400, // Preflight cache: 24 hours
    credentials: true,
  });
}

module.exports = corsMiddleware;
