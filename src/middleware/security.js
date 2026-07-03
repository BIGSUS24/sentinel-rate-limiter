'use strict';

/**
 * @fileoverview Security middleware using Helmet for HTTP header hardening.
 * Since Sentinel is a pure JSON API (no HTML rendering), CSP and
 * Cross-Origin-Embedder-Policy are disabled.
 * @module middleware/security
 */

const helmet = require('helmet');

/**
 * Create and return the Helmet security middleware configured for an API-only service.
 *
 * Applied headers include:
 *  - X-Content-Type-Options: nosniff
 *  - X-Frame-Options: SAMEORIGIN
 *  - Strict-Transport-Security (HSTS)
 *  - X-XSS-Protection
 *  - X-DNS-Prefetch-Control
 *  - Referrer-Policy
 *
 * Disabled:
 *  - Content-Security-Policy (not needed for JSON APIs)
 *  - Cross-Origin-Embedder-Policy (would break API clients)
 *
 * @returns {import('express').RequestHandler} Helmet middleware
 */
function securityMiddleware() {
  return helmet({
    contentSecurityPolicy: false,
    crossOriginEmbedderPolicy: false,
  });
}

module.exports = securityMiddleware;
