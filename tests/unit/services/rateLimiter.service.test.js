'use strict';

const rateLimiterService = require('../../../src/services/rateLimiter.service');
const { getLimiter } = require('../../../src/rate-limiters');

jest.mock('../../../src/rate-limiters', () => {
  const mockLimiter = {
    consume: jest.fn().mockResolvedValue({
      allowed: true,
      remaining: 99,
      retryAfter: 0,
      resetAt: new Date(),
      limit: 100,
    }),
  };
  return {
    getLimiter: jest.fn(() => mockLimiter),
  };
});

describe('RateLimiterService', () => {
  it('should call getLimiter with algorithm and delegate consume', async () => {
    const config = {
      algorithm: 'token-bucket',
      maxRequests: 100,
      windowSizeMs: 60000,
      burstCapacity: 10,
      refillRate: 1.67,
    };

    const result = await rateLimiterService.checkLimit('key-uuid', config);

    expect(getLimiter).toHaveBeenCalledWith('token-bucket');
    expect(result.allowed).toBe(true);
    expect(result.remaining).toBe(99);
  });
});
