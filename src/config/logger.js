/**
 * @module logger
 * @description Winston logger configured for both development (colorized, human-readable)
 * and production (structured JSON) environments. Exposes a Morgan-compatible stream.
 */

const winston = require('winston');
const config = require('./index');

const { combine, timestamp, printf, colorize, json, errors } = winston.format;

/**
 * Development log format — colorized with human-readable timestamps.
 * Includes stack traces for errors and serialized metadata.
 */
const devFormat = combine(
  colorize(),
  timestamp({ format: 'HH:mm:ss' }),
  errors({ stack: true }),
  printf(({ timestamp, level, message, stack, ...meta }) => {
    const metaStr = Object.keys(meta).length ? ` ${JSON.stringify(meta)}` : '';
    if (stack) return `${timestamp} ${level}: ${message}\n${stack}${metaStr}`;
    return `${timestamp} ${level}: ${message}${metaStr}`;
  })
);

/**
 * Production log format — structured JSON with ISO timestamps.
 * Optimized for log aggregation tools (ELK, Datadog, etc.).
 */
const prodFormat = combine(
  timestamp(),
  errors({ stack: true }),
  json()
);

const logger = winston.createLogger({
  level: config.logging.level,
  format: config.isDev ? devFormat : prodFormat,
  defaultMeta: { service: 'sentinel' },
  transports: [
    new winston.transports.Console(),
  ],
});

/**
 * Morgan-compatible write stream.
 * Pipes HTTP request logs through Winston at 'info' level.
 * @type {{ write: (message: string) => void }}
 */
logger.stream = {
  write: (message) => {
    logger.info(message.trim());
  },
};

module.exports = logger;
