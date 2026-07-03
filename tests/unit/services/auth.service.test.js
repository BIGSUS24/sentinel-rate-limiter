'use strict';

const authService = require('../../../src/services/auth.service');
const UserModel = require('../../../src/models/user.model');
const { redis } = require('../../../src/config/redis');
const { ConflictError, UnauthorizedError } = require('../../../src/utils/errors');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

jest.mock('../../../src/models/user.model');

describe('AuthService', () => {
  const testUser = {
    id: 'user-uuid-1',
    email: 'test@example.com',
    password_hash: '$2a$12$somehashhere',
    name: 'Test User',
    role: 'developer',
    is_active: true,
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('register', () => {
    it('should register a new user successfully', async () => {
      UserModel.findByEmail.mockResolvedValue(null);
      UserModel.create.mockResolvedValue(testUser);

      const result = await authService.register({
        email: 'test@example.com',
        password: 'password123',
        name: 'Test User',
      });

      expect(UserModel.findByEmail).toHaveBeenCalledWith('test@example.com');
      expect(UserModel.create).toHaveBeenCalled();
      expect(result.user).not.toHaveProperty('password_hash');
      expect(result.user.email).toBe('test@example.com');
    });

    it('should throw ConflictError if email already exists', async () => {
      UserModel.findByEmail.mockResolvedValue(testUser);

      await expect(
        authService.register({
          email: 'test@example.com',
          password: 'password123',
          name: 'Test User',
        })
      ).rejects.toThrow(ConflictError);
    });
  });

  describe('login', () => {
    it('should login successfully with correct credentials', async () => {
      UserModel.findByEmail.mockResolvedValue(testUser);
      jest.spyOn(bcrypt, 'compare').mockResolvedValue(true);
      jest.spyOn(redis, 'set').mockResolvedValue('OK');

      const result = await authService.login({
        email: 'test@example.com',
        password: 'password123',
      });

      expect(result.accessToken).toBeDefined();
      expect(result.refreshToken).toBeDefined();
      expect(result.user.email).toBe('test@example.com');
    });

    it('should throw UnauthorizedError with invalid password', async () => {
      UserModel.findByEmail.mockResolvedValue(testUser);
      jest.spyOn(bcrypt, 'compare').mockResolvedValue(false);

      await expect(
        authService.login({
          email: 'test@example.com',
          password: 'wrongpassword',
        })
      ).rejects.toThrow(UnauthorizedError);
    });

    it('should throw UnauthorizedError if account is deactivated', async () => {
      UserModel.findByEmail.mockResolvedValue({ ...testUser, is_active: false });

      await expect(
        authService.login({
          email: 'test@example.com',
          password: 'password123',
        })
      ).rejects.toThrow(UnauthorizedError);
    });
  });

  describe('refreshToken', () => {
    it('should refresh tokens successfully', async () => {
      jest.spyOn(redis, 'get').mockResolvedValue(testUser.id);
      jest.spyOn(redis, 'del').mockResolvedValue(1);
      jest.spyOn(redis, 'set').mockResolvedValue('OK');
      UserModel.findById.mockResolvedValue(testUser);

      const result = await authService.refreshToken('some-refresh-token');

      expect(result.accessToken).toBeDefined();
      expect(result.refreshToken).toBeDefined();
    });

    it('should throw UnauthorizedError with invalid refresh token', async () => {
      jest.spyOn(redis, 'get').mockResolvedValue(null);

      await expect(authService.refreshToken('invalid-token')).rejects.toThrow(UnauthorizedError);
    });
  });
});
