'use strict';

/**
 * @fileoverview HTTP request logging middleware combining Morgan (HTTP log format)
 * with Winston (structured transport). Also attaches a unique request ID to every
 * request for distributed tracing.
 * @module middleware/requestLogger
 */

const morgan = require('morgan');
const { v4: uuidv4 } = require('uuid');
const logger = require('../config/logger');

/**
 * Create request logging middleware.
 *
 * Returns an array of two middleware functions:
 *  1. `attachRequestId` — Sets `req.id` from the incoming `X-Request-ID` header
 *     or generates a new UUID v4, then echoes it back via the response header.
 *  2. `morganMiddleware` — Logs each request using Morgan's custom format string,
 *     piped through Winston's stream interface.
 *
 * Usage in app.js:
 * ```js
 * const requestLogger = require('./middleware/requestLogger');
 * app.use(requestLogger());
 * ```
 * Since it returns an array, Express's `app.use()` will register both middleware.
 *
 * @returns {Array<import('express').RequestHandler>} [attachRequestId, morganMiddleware]
 */
function requestLoggerMiddleware() {
  /**
   * Attach a unique request ID to every incoming request.
   * Honors the `X-Request-ID` header if already present (e.g., from an
   * upstream load balancer), otherwise generates a UUID v4.
   *
   * @param {import('express').Request} req
   * @param {import('express').Response} res
   * @param {import('express').NextFunction} next
   */
  const attachRequestId = (req, res, next) => {
    req.id = req.headers['x-request-id'] || uuidv4();
    res.setHeader('X-Request-ID', req.id);
    next();
  };

  // Register custom Morgan tokens
  morgan.token('request-id', (req) => req.id);
  morgan.token('user-id', (req) => (req.user && req.user.id) ? req.user.id : 'anonymous');

  /**
   * Morgan middleware configured with a custom log format that includes:
   *  - Request ID (for tracing)
   *  - HTTP method and URL
   *  - Response status code
   *  - Response content-length
   *  - Response time in ms
   *  - Authenticated user ID (or 'anonymous')
   */
  const morganMiddleware = morgan(
    ':request-id :method :url :status :res[content-length] - :response-time ms :user-id',
    {
      stream: logger.stream,
      // Skip logging for health-check endpoints to reduce noise
      skip: (req) => req.originalUrl === '/health',
    }
  );

  return [attachRequestId, morganMiddleware];
}

module.exports = requestLoggerMiddleware;
