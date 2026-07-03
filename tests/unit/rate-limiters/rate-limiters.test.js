'use strict';

const { getLimiter, ALGORITHMS } = require('../../../src/rate-limiters');
const BaseLimiter = require('../../../src/rate-limiters/base.limiter');
const { redis, scriptShas } = require('../../../src/config/redis');

/**
 * @fileoverview Unit tests for rate limiters.
 */

describe('Rate Limiter Engine', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    scriptShas['fixed-window'] = 'mock-sha-fixed-window';
    scriptShas['token-bucket'] = 'mock-sha-token-bucket';
    scriptShas['sliding-window-log'] = 'mock-sha-sliding-window-log';
    scriptShas['sliding-window-counter'] = 'mock-sha-sliding-window-counter';
    scriptShas['leaky-bucket'] = 'mock-sha-leaky-bucket';
  });

  describe('Factory', () => {
    it('should expose list of supported algorithms', () => {
      expect(ALGORITHMS).toContain('fixed-window');
      expect(ALGORITHMS).toContain('token-bucket');
    });

    it('should return limiter instance for valid algorithm names', () => {
      const limiter = getLimiter('fixed-window');
      expect(limiter).toBeInstanceOf(BaseLimiter);
    });

    it('should throw error for unknown algorithms', () => {
      expect(() => getLimiter('invalid-algo')).toThrow(/Unknown rate limiting algorithm/);
    });
  });

  describe('FixedWindowLimiter', () => {
    it('should build proper keys and call Redis evalsha', async () => {
      const limiter = getLimiter('fixed-window');
      const mockResult = [1, 5, 0, Date.now() + 60000];
      
      const evalshaSpy = jest.spyOn(redis, 'evalsha').mockResolvedValue(mockResult);

      const apiKeyId = 'key-uuid-123';
      const config = {
        maxRequests: 10,
        windowSizeMs: 60000,
      };

      const result = await limiter.consume(apiKeyId, config);

      expect(evalshaSpy).toHaveBeenCalled();
      expect(evalshaSpy.mock.calls[0][0]).toBe('mock-sha-fixed-window'); // Script SHA
      expect(evalshaSpy.mock.calls[0][1]).toBe(1); // Num keys
      expect(evalshaSpy.mock.calls[0][2]).toContain(`rl:fw:${apiKeyId}`); // Key name
      expect(evalshaSpy.mock.calls[0][3]).toBe(config.maxRequests); // maxRequests
      expect(evalshaSpy.mock.calls[0][4]).toBe(config.windowSizeMs); // windowSizeMs

      expect(result.allowed).toBe(true);
      expect(result.remaining).toBe(5);
      expect(result.limit).toBe(config.maxRequests);
    });

    it('should block and set retryAfter when limit is exceeded', async () => {
      const limiter = getLimiter('fixed-window');
      const mockResult = [0, 0, 15000, Date.now() + 60000];
      
      jest.spyOn(redis, 'evalsha').mockResolvedValue(mockResult);

      const result = await limiter.consume('key-123', {
        maxRequests: 10,
        windowSizeMs: 60000,
      });

      expect(result.allowed).toBe(false);
      expect(result.remaining).toBe(0);
      expect(result.retryAfter).toBe(15000);
    });
  });

  describe('TokenBucketLimiter', () => {
    it('should build proper keys and call Redis evalsha', async () => {
      const limiter = getLimiter('token-bucket');
      const mockResult = [1, 8, 0];
      
      const evalshaSpy = jest.spyOn(redis, 'evalsha').mockResolvedValue(mockResult);

      const config = {
        burstCapacity: 10,
        refillRate: 1.67,
      };

      const result = await limiter.consume('key-tb-123', config);

      expect(evalshaSpy).toHaveBeenCalled();
      expect(evalshaSpy.mock.calls[0][0]).toBe('mock-sha-token-bucket');
      expect(evalshaSpy.mock.calls[0][2]).toBe('rl:tb:key-tb-123');
      expect(evalshaSpy.mock.calls[0][3]).toBe(config.burstCapacity);
      expect(evalshaSpy.mock.calls[0][4]).toBe(config.refillRate);

      expect(result.allowed).toBe(true);
      expect(result.remaining).toBe(8);
    });
  });

  describe('SlidingWindowLogLimiter', () => {
    it('should build proper keys and call Redis evalsha', async () => {
      const limiter = getLimiter('sliding-window-log');
      const mockResult = [1, 5, 0];
      
      const evalshaSpy = jest.spyOn(redis, 'evalsha').mockResolvedValue(mockResult);

      const config = {
        maxRequests: 10,
        windowSizeMs: 60000,
      };

      const result = await limiter.consume('key-swl-123', config);

      expect(evalshaSpy).toHaveBeenCalled();
      expect(evalshaSpy.mock.calls[0][0]).toBe('mock-sha-sliding-window-log');
      expect(evalshaSpy.mock.calls[0][2]).toBe('rl:swl:key-swl-123');
      expect(evalshaSpy.mock.calls[0][3]).toBe(config.maxRequests);
      expect(evalshaSpy.mock.calls[0][4]).toBe(config.windowSizeMs);

      expect(result.allowed).toBe(true);
      expect(result.remaining).toBe(5);
    });
  });

  describe('SlidingWindowCounterLimiter', () => {
    it('should build proper keys and call Redis evalsha', async () => {
      const limiter = getLimiter('sliding-window-counter');
      const mockResult = [1, 7, 0];
      
      const evalshaSpy = jest.spyOn(redis, 'evalsha').mockResolvedValue(mockResult);

      const config = {
        maxRequests: 10,
        windowSizeMs: 60000,
      };

      const result = await limiter.consume('key-swc-123', config);

      expect(evalshaSpy).toHaveBeenCalled();
      expect(evalshaSpy.mock.calls[0][0]).toBe('mock-sha-sliding-window-counter');
      expect(evalshaSpy.mock.calls[0][2]).toContain('rl:swc:key-swc-123:');
      expect(evalshaSpy.mock.calls[0][3]).toContain('rl:swc:key-swc-123:');
      expect(evalshaSpy.mock.calls[0][4]).toBe(config.maxRequests);
      expect(evalshaSpy.mock.calls[0][5]).toBe(config.windowSizeMs);

      expect(result.allowed).toBe(true);
      expect(result.remaining).toBe(7);
    });
  });

  describe('LeakyBucketLimiter', () => {
    it('should build proper keys and call Redis evalsha', async () => {
      const limiter = getLimiter('leaky-bucket');
      const mockResult = [1, 3, 0];
      
      const evalshaSpy = jest.spyOn(redis, 'evalsha').mockResolvedValue(mockResult);

      const config = {
        burstCapacity: 5,
        refillRate: 0.5,
        maxRequests: 10,
      };

      const result = await limiter.consume('key-lb-123', config);

      expect(evalshaSpy).toHaveBeenCalled();
      expect(evalshaSpy.mock.calls[0][0]).toBe('mock-sha-leaky-bucket');
      expect(evalshaSpy.mock.calls[0][2]).toBe('rl:lb:key-lb-123');
      expect(evalshaSpy.mock.calls[0][3]).toBe(config.burstCapacity);
      expect(evalshaSpy.mock.calls[0][4]).toBe(config.refillRate);

      expect(result.allowed).toBe(true);
      expect(result.remaining).toBe(3);
      expect(result.limit).toBe(config.maxRequests);
    });
  });
});
