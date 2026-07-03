/**
 * @module redis
 * @description Redis client (ioredis) with automatic reconnection and Lua script loader.
 * Exports the redis instance, a loadLuaScripts() function that pre-loads all .lua files
 * from src/lua/ into Redis via SCRIPT LOAD, and a scriptShas map for EVALSHA calls.
 */

const Redis = require('ioredis');
const fs = require('fs');
const path = require('path');
const config = require('./index');
const logger = require('./logger');

const redis = new Redis(config.redis.url, {
  maxRetriesPerRequest: config.redis.maxRetriesPerRequest,
  retryStrategy(times) {
    const delay = Math.min(times * config.redis.retryDelayMs, 10000);
    logger.warn(`Redis reconnecting... attempt ${times}, delay: ${delay}ms`);
    return delay;
  },
  lazyConnect: true,
});

redis.on('connect', () => {
  logger.info('Redis connected');
});

redis.on('error', (err) => {
  logger.error('Redis error', { error: err.message });
});

redis.on('close', () => {
  logger.warn('Redis connection closed');
});

/**
 * Map of Lua script names to their loaded SHA1 hashes.
 * Populated by loadLuaScripts(). Used with redis.evalsha() for atomic operations.
 * @type {Object.<string, string>}
 */
const scriptShas = {};

/**
 * Load all Lua scripts from the src/lua/ directory into Redis using SCRIPT LOAD.
 * Each script's SHA is stored in the scriptShas object keyed by filename (without extension).
 * @returns {Promise<void>}
 * @throws {Error} If any script fails to load
 */
async function loadLuaScripts() {
  const luaDir = path.join(__dirname, '..', 'lua');

  if (!fs.existsSync(luaDir)) {
    logger.warn('Lua scripts directory not found, skipping script loading');
    return;
  }

  const files = fs.readdirSync(luaDir).filter((f) => f.endsWith('.lua'));

  for (const file of files) {
    const scriptName = path.basename(file, '.lua');
    const scriptContent = fs.readFileSync(path.join(luaDir, file), 'utf8');

    try {
      const sha = await redis.script('LOAD', scriptContent);
      scriptShas[scriptName] = sha;
      logger.debug(`Loaded Lua script: ${scriptName} (SHA: ${sha.substring(0, 8)}...)`);
    } catch (error) {
      logger.error(`Failed to load Lua script: ${scriptName}`, { error: error.message });
      throw error;
    }
  }

  logger.info(`Loaded ${files.length} Lua scripts`);
}

module.exports = { redis, loadLuaScripts, scriptShas };
