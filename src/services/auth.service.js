'use strict';

/**
 * @fileoverview Authentication service for the Sentinel rate limiting gateway.
 * Handles user registration, login, JWT token generation, and refresh token management.
 * Refresh tokens are stored in Redis with configurable TTL for fast invalidation.
 * @module services/auth.service
 */

const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const config = require('../config');
const logger = require('../config/logger');
const { redis } = require('../config/redis');
const UserModel = require('../models/user.model');
const { ConflictError, UnauthorizedError } = require('../utils/errors');

const SALT_ROUNDS = 12;
const REFRESH_TOKEN_BYTES = 40;
const REFRESH_TOKEN_PREFIX = 'refresh:';

class AuthService {
  /**
   * Register a new user account.
   * Hashes the password with bcrypt and stores the user in PostgreSQL.
   *
   * @param {Object} params - Registration parameters
   * @param {string} params.email - User email address
   * @param {string} params.password - Plain-text password (will be hashed)
   * @param {string} params.name - User display name
   * @returns {Promise<{user: Object}>} Created user object (without password_hash)
   * @throws {ConflictError} If a user with the given email already exists
   */
  async register({ email, password, name }) {
    const existingUser = await UserModel.findByEmail(email);
    if (existingUser) {
      throw new ConflictError('A user with this email already exists');
    }

    const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);
    const user = await UserModel.create({ email, passwordHash, name, role: 'developer' });

    logger.info('User registered successfully', { userId: user.id, email: user.email });

    return { user: this._sanitizeUser(user) };
  }

  /**
   * Authenticate a user with email and password.
   * Returns JWT access token and a Redis-backed refresh token on success.
   *
   * @param {Object} params - Login credentials
   * @param {string} params.email - User email address
   * @param {string} params.password - Plain-text password
   * @returns {Promise<{user: Object, accessToken: string, refreshToken: string}>}
   * @throws {UnauthorizedError} If email doesn't exist or password is incorrect
   */
  async login({ email, password }) {
    const user = await UserModel.findByEmail(email);
    if (!user) {
      throw new UnauthorizedError('Invalid email or password');
    }

    if (!user.is_active) {
      throw new UnauthorizedError('Account is deactivated');
    }

    const isPasswordValid = await bcrypt.compare(password, user.password_hash);
    if (!isPasswordValid) {
      throw new UnauthorizedError('Invalid email or password');
    }

    const tokens = await this.generateTokens(user);

    logger.info('User logged in successfully', { userId: user.id, email: user.email });

    return {
      user: this._sanitizeUser(user),
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
    };
  }

  /**
   * Refresh an expired access token using a valid refresh token.
   * The old refresh token is consumed (deleted from Redis) and a new pair is issued.
   *
   * @param {string} token - The refresh token string
   * @returns {Promise<{accessToken: string, refreshToken: string}>} New token pair
   * @throws {UnauthorizedError} If the refresh token is invalid, expired, or already consumed
   */
  async refreshToken(token) {
    const redisKey = `${REFRESH_TOKEN_PREFIX}${token}`;
    const userId = await redis.get(redisKey);

    if (!userId) {
      throw new UnauthorizedError('Invalid or expired refresh token');
    }

    // Consume the old refresh token (one-time use)
    await redis.del(redisKey);

    const user = await UserModel.findById(userId);
    if (!user) {
      throw new UnauthorizedError('User not found');
    }

    if (!user.is_active) {
      throw new UnauthorizedError('Account is deactivated');
    }

    const tokens = await this.generateTokens(user);

    logger.info('Tokens refreshed successfully', { userId: user.id });

    return {
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
    };
  }

  /**
   * Generate a JWT access token and a Redis-backed refresh token for a user.
   * The access token contains { id, email, role } claims.
   * The refresh token is a random hex string stored in Redis keyed by `refresh:{token}`
   * with the userId as the value and TTL derived from config.
   *
   * @param {Object} user - User record from the database
   * @param {string} user.id - User UUID
   * @param {string} user.email - User email
   * @param {string} user.role - User role (developer|admin)
   * @returns {Promise<{accessToken: string, refreshToken: string}>}
   */
  async generateTokens(user) {
    const accessToken = jwt.sign(
      { id: user.id, email: user.email, role: user.role },
      config.jwt.secret,
      { expiresIn: config.jwt.expiresIn }
    );

    const refreshToken = crypto.randomBytes(REFRESH_TOKEN_BYTES).toString('hex');
    const redisKey = `${REFRESH_TOKEN_PREFIX}${refreshToken}`;

    // Parse the refresh expiry config (e.g., '7d' → seconds)
    const refreshTtlSeconds = this._parseExpiryToSeconds(config.jwt.refreshExpiresIn);

    await redis.set(redisKey, user.id, 'EX', refreshTtlSeconds);

    return { accessToken, refreshToken };
  }

  /**
   * Remove sensitive fields from a user object before returning it to the client.
   *
   * @param {Object} user - Raw user database row
   * @returns {Object} Sanitized user object without password_hash
   * @private
   */
  _sanitizeUser(user) {
    const { password_hash, ...sanitized } = user;
    return sanitized;
  }

  /**
   * Parse a human-readable expiry string (e.g., '7d', '24h', '60m') into seconds.
   * Falls back to 7 days if the format is unrecognized.
   *
   * @param {string} expiry - Expiry string with unit suffix
   * @returns {number} Duration in seconds
   * @private
   */
  _parseExpiryToSeconds(expiry) {
    if (!expiry || typeof expiry !== 'string') {
      return 7 * 24 * 60 * 60; // default: 7 days
    }

    const match = expiry.match(/^(\d+)([smhd])$/);
    if (!match) {
      return 7 * 24 * 60 * 60; // default: 7 days
    }

    const value = parseInt(match[1], 10);
    const unit = match[2];

    switch (unit) {
      case 's': return value;
      case 'm': return value * 60;
      case 'h': return value * 60 * 60;
      case 'd': return value * 24 * 60 * 60;
      default: return 7 * 24 * 60 * 60;
    }
  }
}

module.exports = new AuthService();
