'use strict';

const rateLimiterMiddleware = require('../../../src/middleware/rateLimiter');
const { getLimiter } = require('../../../src/rate-limiters');
const { RateLimitError, AppError } = require('../../../src/utils/errors');
const Analytics = require('../../../src/models/analytics.model');

jest.mock('../../../src/rate-limiters');
jest.mock('../../../src/models/analytics.model');

describe('RateLimiter Middleware', () => {
  let mockReq;
  let mockRes;
  let nextFn;
  let mockLimiter;

  beforeEach(() => {
    mockReq = {
      apiKey: {
        id: 'key-uuid',
        algorithm: 'token-bucket',
        maxRequests: 100,
        windowSizeMs: 60000,
        burstCapacity: 10,
        refillRate: 1.67,
      },
      originalUrl: '/api/v1/gateway/ping',
      method: 'GET',
      ip: '127.0.0.1',
      headers: {},
      id: 'req-123',
    };
    mockRes = {
      setHeader: jest.fn(),
    };
    nextFn = jest.fn();
    mockLimiter = {
      consume: jest.fn(),
    };
    getLimiter.mockReturnValue(mockLimiter);
    jest.clearAllMocks();
  });

  it('should allow request and set rate limit headers if within limit', async () => {
    const mockResult = {
      allowed: true,
      remaining: 99,
      retryAfter: 0,
      resetAt: new Date(Date.now() + 60000),
      limit: 100,
    };
    mockLimiter.consume.mockResolvedValue(mockResult);
    Analytics.logRequest.mockImplementation(() => {});

    const middleware = rateLimiterMiddleware();
    await middleware(mockReq, mockRes, nextFn);

    expect(getLimiter).toHaveBeenCalledWith('token-bucket');
    expect(mockLimiter.consume).toHaveBeenCalledWith('key-uuid', {
      maxRequests: 100,
      windowSizeMs: 60000,
      burstCapacity: 10,
      refillRate: 1.67,
    });
    expect(mockRes.setHeader).toHaveBeenCalledWith('X-RateLimit-Limit', 100);
    expect(mockRes.setHeader).toHaveBeenCalledWith('X-RateLimit-Remaining', 99);
    expect(nextFn).toHaveBeenCalledWith();
  });

  it('should block request, set Retry-After, and throw RateLimitError if limit is exceeded', async () => {
    const resetTime = new Date(Date.now() + 15000);
    const mockResult = {
      allowed: false,
      remaining: 0,
      retryAfter: 15000,
      resetAt: resetTime,
      limit: 100,
    };
    mockLimiter.consume.mockResolvedValue(mockResult);

    const middleware = rateLimiterMiddleware();
    await middleware(mockReq, mockRes, nextFn);

    expect(mockRes.setHeader).toHaveBeenCalledWith('Retry-After', 15);
    expect(nextFn).toHaveBeenCalledWith(expect.any(RateLimitError));
  });

  it('should bypass middleware (call next) if req.apiKey is missing', async () => {
    delete mockReq.apiKey;
    const middleware = rateLimiterMiddleware();
    await middleware(mockReq, mockRes, nextFn);

    expect(nextFn).toHaveBeenCalledWith();
  });
});
