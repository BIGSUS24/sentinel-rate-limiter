'use strict';

const analyticsService = require('../../../src/services/analytics.service');
const AnalyticsModel = require('../../../src/models/analytics.model');
const ApiKeyModel = require('../../../src/models/apiKey.model');
const { NotFoundError, ForbiddenError } = require('../../../src/utils/errors');

jest.mock('../../../src/models/analytics.model');
jest.mock('../../../src/models/apiKey.model');

describe('AnalyticsService', () => {
  const userId = 'user-uuid-1';
  const apiKeyId = 'key-uuid-1';
  const mockApiKey = {
    id: apiKeyId,
    user_id: userId,
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('getUsageStats', () => {
    it('should delegate to AnalyticsModel.getUsageStats with defaulted dates', async () => {
      const mockResult = { total_requests: 100, rate_limited_count: 5 };
      AnalyticsModel.getUsageStats.mockResolvedValue(mockResult);

      const result = await analyticsService.getUsageStats(userId);

      expect(AnalyticsModel.getUsageStats).toHaveBeenCalledWith(
        userId,
        expect.objectContaining({
          startDate: expect.any(String),
          endDate: expect.any(String),
        })
      );
      expect(result).toEqual(mockResult);
    });
  });

  describe('getKeyUsageStats', () => {
    it('should verify ownership and return stats', async () => {
      ApiKeyModel.findById.mockResolvedValue(mockApiKey);
      AnalyticsModel.getKeyUsageStats.mockResolvedValue({ total: 50 });

      const result = await analyticsService.getKeyUsageStats(userId, apiKeyId);

      expect(ApiKeyModel.findById).toHaveBeenCalledWith(apiKeyId);
      expect(AnalyticsModel.getKeyUsageStats).toHaveBeenCalledWith(
        apiKeyId,
        expect.any(Object)
      );
      expect(result).toEqual({ total: 50 });
    });

    it('should throw NotFoundError if key is missing', async () => {
      ApiKeyModel.findById.mockResolvedValue(null);

      await expect(analyticsService.getKeyUsageStats(userId, apiKeyId)).rejects.toThrow(NotFoundError);
    });

    it('should throw ForbiddenError if key belongs to another user', async () => {
      ApiKeyModel.findById.mockResolvedValue({ ...mockApiKey, user_id: 'other-user' });

      await expect(analyticsService.getKeyUsageStats(userId, apiKeyId)).rejects.toThrow(ForbiddenError);
    });
  });

  describe('getTopEndpoints', () => {
    it('should delegate to AnalyticsModel', async () => {
      AnalyticsModel.getTopEndpoints.mockResolvedValue([]);
      await analyticsService.getTopEndpoints(userId);
      expect(AnalyticsModel.getTopEndpoints).toHaveBeenCalled();
    });
  });

  describe('getRateLimitHits', () => {
    it('should delegate to AnalyticsModel', async () => {
      AnalyticsModel.getRateLimitHits.mockResolvedValue([]);
      await analyticsService.getRateLimitHits(userId);
      expect(AnalyticsModel.getRateLimitHits).toHaveBeenCalled();
    });
  });
});
