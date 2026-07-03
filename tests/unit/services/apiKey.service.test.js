'use strict';

const apiKeyService = require('../../../src/services/apiKey.service');
const ApiKeyModel = require('../../../src/models/apiKey.model');
const { redis } = require('../../../src/config/redis');
const { NotFoundError, ForbiddenError, UnauthorizedError } = require('../../../src/utils/errors');

jest.mock('../../../src/models/apiKey.model');

describe('ApiKeyService', () => {
  const userId = 'user-uuid-1';
  const keyId = 'key-uuid-1';
  const mockApiKey = {
    id: keyId,
    user_id: userId,
    name: 'Development Key',
    key_prefix: 'sntnl_abcdef',
    key_hash: 'mock-hash-value-1234',
    algorithm: 'token-bucket',
    max_requests: 100,
    window_size_ms: 60000,
    burst_capacity: 10,
    refill_rate: 1.67,
    is_active: true,
    expires_at: null,
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('create', () => {
    it('should generate and save an API key', async () => {
      ApiKeyModel.create.mockResolvedValue(mockApiKey);

      const result = await apiKeyService.create(userId, {
        name: 'Development Key',
        algorithm: 'token-bucket',
        maxRequests: 100,
        windowSizeMs: 60000,
        burstCapacity: 10,
        refillRate: 1.67,
      });

      expect(ApiKeyModel.create).toHaveBeenCalled();
      expect(result.apiKey).toEqual(mockApiKey);
      expect(result.rawKey).toBeDefined();
    });
  });

  describe('getById', () => {
    it('should return the key if owned by requesting user', async () => {
      ApiKeyModel.findById.mockResolvedValue(mockApiKey);

      const result = await apiKeyService.getById(userId, keyId);
      expect(result).toEqual(mockApiKey);
    });

    it('should throw NotFoundError if key does not exist', async () => {
      ApiKeyModel.findById.mockResolvedValue(null);

      await expect(apiKeyService.getById(userId, keyId)).rejects.toThrow(NotFoundError);
    });

    it('should throw ForbiddenError if user is not the owner', async () => {
      ApiKeyModel.findById.mockResolvedValue(mockApiKey);

      await expect(apiKeyService.getById('other-user-id', keyId)).rejects.toThrow(ForbiddenError);
    });
  });

  describe('update', () => {
    it('should update key config and invalidate cache', async () => {
      ApiKeyModel.findById.mockResolvedValue(mockApiKey);
      ApiKeyModel.update.mockResolvedValue({ ...mockApiKey, name: 'Updated Key' });
      jest.spyOn(redis, 'del').mockResolvedValue(1);

      const result = await apiKeyService.update(userId, keyId, { name: 'Updated Key' });

      expect(ApiKeyModel.update).toHaveBeenCalledWith(keyId, { name: 'Updated Key' });
      expect(redis.del).toHaveBeenCalled();
      expect(result.name).toBe('Updated Key');
    });
  });

  describe('revoke', () => {
    it('should revoke key and invalidate cache', async () => {
      ApiKeyModel.findById.mockResolvedValue(mockApiKey);
      ApiKeyModel.revoke.mockResolvedValue({ ...mockApiKey, is_active: false });
      jest.spyOn(redis, 'del').mockResolvedValue(1);

      const result = await apiKeyService.revoke(userId, keyId);

      expect(ApiKeyModel.revoke).toHaveBeenCalledWith(keyId);
      expect(redis.del).toHaveBeenCalled();
      expect(result.is_active).toBe(false);
    });
  });

  describe('rotate', () => {
    it('should rotate key material and return new raw key', async () => {
      ApiKeyModel.findById.mockResolvedValue(mockApiKey);
      ApiKeyModel.update.mockResolvedValue({ ...mockApiKey, key_prefix: 'sntnl_rotated' });
      jest.spyOn(redis, 'del').mockResolvedValue(1);

      const result = await apiKeyService.rotate(userId, keyId);

      expect(redis.del).toHaveBeenCalled();
      expect(result.rawKey).toBeDefined();
      expect(result.apiKey.key_prefix).toBe('sntnl_rotated');
    });
  });

  describe('validateApiKey', () => {
    it('should return from cache if key is present', async () => {
      jest.spyOn(redis, 'get').mockResolvedValue(JSON.stringify(mockApiKey));

      const result = await apiKeyService.validateApiKey('sntnl_abcdef_somekey');

      expect(result.id).toBe(keyId);
      expect(ApiKeyModel.findByHash).not.toHaveBeenCalled();
    });

    it('should fetch from DB on cache miss and store in cache', async () => {
      jest.spyOn(redis, 'get').mockResolvedValue(null);
      ApiKeyModel.findByHash.mockResolvedValue(mockApiKey);
      jest.spyOn(redis, 'set').mockResolvedValue('OK');

      const result = await apiKeyService.validateApiKey('sntnl_abcdef_somekey');

      expect(ApiKeyModel.findByHash).toHaveBeenCalled();
      expect(redis.set).toHaveBeenCalled();
      expect(result.id).toBe(keyId);
    });

    it('should throw UnauthorizedError if key has expired', async () => {
      const expiredKey = {
        ...mockApiKey,
        expires_at: new Date(Date.now() - 10000).toISOString(),
      };
      jest.spyOn(redis, 'get').mockResolvedValue(null);
      ApiKeyModel.findByHash.mockResolvedValue(expiredKey);

      await expect(apiKeyService.validateApiKey('sntnl_expired')).rejects.toThrow(UnauthorizedError);
    });
  });
});
