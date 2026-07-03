'use strict';

// Require express-async-errors first to automatically handle rejected promises in handlers
require('express-async-errors');
const express = require('express');
const securityMiddleware = require('./middleware/security');
const corsMiddleware = require('./middleware/cors');
const requestLoggerMiddleware = require('./middleware/requestLogger');
const { errorHandler, notFoundHandler } = require('./middleware/errorHandler');
const routes = require('./routes');

/**
 * @fileoverview Express application bootstrap.
 * Configures global middleware and mounts the api router.
 * @module app
 */

const app = express();

// Trust reverse proxy (e.g. Nginx, Cloudflare, AWS ALB) for accurate client IPs
app.set('trust proxy', true);

// 1. Security Headers (Helmet)
app.use(securityMiddleware());

// 2. CORS policy configuration
app.use(corsMiddleware());

// 3. Request Body Parsing
app.use(express.json({ limit: '10kb' }));
app.use(express.urlencoded({ extended: false, limit: '10kb' }));

// 4. Request IDs and HTTP logging (Morgan + Winston integration)
const [attachRequestId, morganMiddleware] = requestLoggerMiddleware();
app.use(attachRequestId);
app.use(morganMiddleware);

// 5. Application API routes
app.use('/api/v1', routes);

// 6. 404 Route Catch-All
app.use(notFoundHandler);

// 7. Global Error Handler Middleware
app.use(errorHandler);

module.exports = app;
