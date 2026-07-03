'use strict';

const app = require('./app');
const config = require('./config');
const logger = require('./config/logger');
const { connectDB, runMigrations, pool } = require('./config/database');
const { redis, loadLuaScripts } = require('./config/redis');

/**
 * @fileoverview Main server file. Connects backing databases and starts the HTTP port listener.
 * Handles signal intercepts for clean, zero-downtime-capable graceful terminations.
 * @module server
 */

let httpServer = null;

/**
 * Initialize all backing systems and boot the HTTP listener.
 */
async function startServer() {
  try {
    logger.info('Initializing Sentinel backing components...');

    // 1. Connect to Redis
    await redis.connect();
    // logger.info is handled by the 'connect' event listener in redis.js

    // 2. Load Lua scripts
    await loadLuaScripts();

    // 3. Connect to PostgreSQL
    await connectDB();

    // 4. Execute migrations
    await runMigrations();

    // 5. Start listener
    httpServer = app.listen(config.port, () => {
      logger.info('Sentinel distributed rate limiting gateway is ONLINE', {
        port: config.port,
        env: config.nodeEnv,
        pid: process.pid,
      });
    });

    // Register shutdown hooks
    setupShutdownHooks();
  } catch (error) {
    logger.error('Failed to initialize application server', {
      error: error.message,
      stack: error.stack,
    });
    
    // Attempt cleanup if possible
    try {
      await redis.quit();
      await pool.end();
    } catch (_) {
      // Ignore cleanup errors on startup failure
    }
    
    process.exit(1);
  }
}

/**
 * Register process signal listeners to perform resource cleanups.
 */
function setupShutdownHooks() {
  const terminationSignals = ['SIGINT', 'SIGTERM'];

  terminationSignals.forEach((signal) => {
    process.on(signal, async () => {
      logger.warn(`Received ${signal} signal. Beginning graceful shutdown sequence...`);

      // 1. Close HTTP server immediately to stop accepting new requests
      if (httpServer) {
        httpServer.close(() => {
          logger.info('Express HTTP server closed.');
        });
      }

      // 2. Wrap async cleanups with timeout guard to prevent hanging processes
      const cleanupPromise = Promise.all([
        redis.quit().then(() => logger.info('Redis connection closed.')),
        pool.end().then(() => logger.info('PostgreSQL pool closed.')),
      ]);

      // Give connections 5 seconds to drain/close cleanly
      const timeoutPromise = new Promise((_, reject) => {
        setTimeout(() => reject(new Error('Shutdown timeout exceeded')), 5000);
      });

      try {
        await Promise.race([cleanupPromise, timeoutPromise]);
        logger.info('All resources terminated cleanly. Process exiting.');
        process.exit(0);
      } catch (err) {
        logger.error('Resource cleanup encountered errors or timed out', { error: err.message });
        process.exit(1);
      }
    });
  });

  // Handle unhandled errors
  process.on('unhandledRejection', (reason, promise) => {
    logger.error('Unhandled Promise Rejection detected', {
      reason: reason instanceof Error ? reason.message : reason,
      stack: reason instanceof Error ? reason.stack : undefined,
    });
  });

  process.on('uncaughtException', (error) => {
    logger.error('Uncaught exception crashed the process', {
      error: error.message,
      stack: error.stack,
    });
    
    // Synchronous exit on uncaughtException (node standard practice to prevent undefined behavior)
    process.exit(1);
  });
}

// Start
startServer();
