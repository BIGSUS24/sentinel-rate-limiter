'use strict';

const { apiKeyAuth } = require('../../../src/middleware/apiKeyAuth');
const ApiKey = require('../../../src/models/apiKey.model');
const { redis } = require('../../../src/config/redis');
const { UnauthorizedError } = require('../../../src/utils/errors');

jest.mock('../../../src/models/apiKey.model');

describe('ApiKeyAuth Middleware', () => {
  let mockReq;
  let mockRes;
  let nextFn;

  beforeEach(() => {
    mockReq = {
      headers: {},
      id: 'req-123',
    };
    mockRes = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn().mockReturnThis(),
    };
    nextFn = jest.fn();
    jest.clearAllMocks();
  });

  it('should authenticate a request with a valid API key from database on cache miss', async () => {
    mockReq.headers['x-api-key'] = 'sntnl_testkey123';
    const mockApiKeyData = {
      id: 'key-uuid',
      user_id: 'user-uuid',
      name: 'Test Key',
      algorithm: 'token-bucket',
      max_requests: 100,
      window_size_ms: 60000,
      burst_capacity: 10,
      refill_rate: 1.67,
      is_active: true,
    };

    jest.spyOn(redis, 'get').mockResolvedValue(null);
    jest.spyOn(redis, 'set').mockResolvedValue('OK');
    ApiKey.findByHash.mockResolvedValue(mockApiKeyData);
    ApiKey.updateLastUsed.mockResolvedValue();

    await apiKeyAuth(mockReq, mockRes, nextFn);

    expect(ApiKey.findByHash).toHaveBeenCalled();
    expect(mockReq.apiKey).toEqual(
      expect.objectContaining({
        id: 'key-uuid',
        userId: 'user-uuid',
        algorithm: 'token-bucket',
        maxRequests: 100,
        windowSizeMs: 60000,
        burstCapacity: 10,
        refillRate: 1.67,
      })
    );
    expect(nextFn).toHaveBeenCalledWith();
  });

  it('should authenticate a request with a valid API key from cache on cache hit', async () => {
    mockReq.headers['x-api-key'] = 'sntnl_testkey123';
    const mockApiKeyData = {
      id: 'key-uuid',
      user_id: 'user-uuid',
      name: 'Test Key',
      algorithm: 'token-bucket',
      max_requests: 100,
      window_size_ms: 60000,
      burst_capacity: 10,
      refill_rate: 1.67,
      is_active: true,
    };

    jest.spyOn(redis, 'get').mockResolvedValue(JSON.stringify(mockApiKeyData));
    ApiKey.updateLastUsed.mockResolvedValue();

    await apiKeyAuth(mockReq, mockRes, nextFn);

    expect(ApiKey.findByHash).not.toHaveBeenCalled();
    expect(mockReq.apiKey).toEqual(
      expect.objectContaining({
        id: 'key-uuid',
        algorithm: 'token-bucket',
        maxRequests: 100,
      })
    );
    expect(nextFn).toHaveBeenCalledWith();
  });

  it('should fail with UnauthorizedError if X-API-Key header is missing', async () => {
    await apiKeyAuth(mockReq, mockRes, nextFn);

    expect(nextFn).toHaveBeenCalledWith(expect.any(UnauthorizedError));
  });

  it('should fail with UnauthorizedError if API key status is not active', async () => {
    mockReq.headers['x-api-key'] = 'sntnl_testkey123';
    const mockApiKeyData = {
      id: 'key-uuid',
      is_active: false,
    };
    jest.spyOn(redis, 'get').mockResolvedValue(JSON.stringify(mockApiKeyData));

    await apiKeyAuth(mockReq, mockRes, nextFn);

    expect(nextFn).toHaveBeenCalledWith(expect.any(UnauthorizedError));
  });
});
