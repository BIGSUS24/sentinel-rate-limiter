'use strict';

/**
 * @fileoverview Cryptographic utilities for API key generation, hashing,
 * and constant-time comparison. Uses Node.js built-in crypto module exclusively.
 * @module utils/crypto
 */

const crypto = require('crypto');

/**
 * Prefix applied to all generated API keys for easy identification.
 * @constant {string}
 */
const API_KEY_PREFIX = 'sntnl_';

/**
 * Number of random bytes used to generate the API key body.
 * @constant {number}
 */
const API_KEY_BYTES = 32;

/**
 * Number of characters from the raw key to store as the visible prefix.
 * Used for display purposes so users can identify keys without exposing the full value.
 * @constant {number}
 */
const API_KEY_PREFIX_LENGTH = 12;

/**
 * Number of random bytes used to generate refresh tokens.
 * @constant {number}
 */
const REFRESH_TOKEN_BYTES = 64;

/**
 * Generate a new API key with its prefix and hash.
 *
 * The raw key is formatted as `sntnl_<64 hex chars>` (prefix + 32 random bytes).
 * The prefix is the first 12 characters of the raw key (for display/identification).
 * The hash is the SHA-256 hex digest of the full raw key (stored in DB for lookup).
 *
 * @returns {{ raw: string, prefix: string, hash: string }}
 *   raw    — Full API key (shown to user once, never stored)
 *   prefix — First 12 chars of raw key (stored for display)
 *   hash   — SHA-256 hex of raw key (stored for lookup)
 */
function generateApiKey() {
  const randomPart = crypto.randomBytes(API_KEY_BYTES).toString('hex');
  const raw = `${API_KEY_PREFIX}${randomPart}`;
  const prefix = raw.substring(0, API_KEY_PREFIX_LENGTH);
  const hash = hashApiKey(raw);

  return { raw, prefix, hash };
}

/**
 * Hash an API key using SHA-256.
 * Used both during key generation and during authentication to
 * look up the key by its hash.
 *
 * @param {string} rawKey - The full raw API key to hash
 * @returns {string} SHA-256 hex digest of the key
 */
function hashApiKey(rawKey) {
  return crypto.createHash('sha256').update(rawKey, 'utf8').digest('hex');
}

/**
 * Generate a cryptographically secure refresh token.
 *
 * @returns {string} 128-character hex string (64 random bytes)
 */
function generateRefreshToken() {
  return crypto.randomBytes(REFRESH_TOKEN_BYTES).toString('hex');
}

/**
 * Perform a constant-time comparison of two strings.
 * Prevents timing attacks when comparing secrets (e.g., tokens, hashes).
 *
 * Returns false immediately if lengths differ (length itself is not secret),
 * then uses crypto.timingSafeEqual for constant-time byte comparison.
 *
 * @param {string} a - First string
 * @param {string} b - Second string
 * @returns {boolean} True if the strings are equal
 */
function timingSafeCompare(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') {
    return false;
  }

  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');

  if (bufA.length !== bufB.length) {
    return false;
  }

  return crypto.timingSafeEqual(bufA, bufB);
}

module.exports = {
  generateApiKey,
  hashApiKey,
  generateRefreshToken,
  timingSafeCompare,
};
