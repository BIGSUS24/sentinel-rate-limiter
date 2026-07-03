'use strict';

const apiResponse = require('../../../src/utils/apiResponse');
const { ValidationError, RateLimitError } = require('../../../src/utils/errors');

/**
 * @fileoverview Unit tests for standardized API response helper.
 */

describe('API Response Helpers', () => {
  let mockRes;

  beforeEach(() => {
    mockRes = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn().mockReturnThis(),
      end: jest.fn().mockReturnThis(),
    };
  });

  describe('success', () => {
    it('should format a success response with status 200', () => {
      const data = { id: 1, name: 'Test' };
      apiResponse.success(mockRes, data);

      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith(
        expect.objectContaining({
          success: true,
          data,
          timestamp: expect.any(String),
        })
      );
    });

    it('should support custom status code', () => {
      const data = { message: 'Accepted' };
      apiResponse.success(mockRes, data, 202);

      expect(mockRes.status).toHaveBeenCalledWith(202);
    });
  });

  describe('created', () => {
    it('should format a created response with status 201', () => {
      const data = { id: 2, name: 'New Resource' };
      apiResponse.created(mockRes, data);

      expect(mockRes.status).toHaveBeenCalledWith(201);
      expect(mockRes.json).toHaveBeenCalledWith(
        expect.objectContaining({
          success: true,
          data,
          timestamp: expect.any(String),
        })
      );
    });
  });

  describe('noContent', () => {
    it('should send response with status 204 and end it', () => {
      apiResponse.noContent(mockRes);

      expect(mockRes.status).toHaveBeenCalledWith(204);
      expect(mockRes.end).toHaveBeenCalled();
    });
  });

  describe('paginated', () => {
    it('should format a paginated response with status 200 and meta', () => {
      const data = [{ id: 1 }, { id: 2 }];
      const meta = {
        page: 1,
        limit: 10,
        total: 50,
        totalPages: 5,
        hasNext: true,
        hasPrev: false,
      };

      apiResponse.paginated(mockRes, data, meta);

      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith(
        expect.objectContaining({
          success: true,
          data,
          pagination: meta,
          timestamp: expect.any(String),
        })
      );
    });
  });

  describe('error', () => {
    it('should format default error as 500 internal server error', () => {
      const err = new Error('Unexpected database down');
      apiResponse.error(mockRes, err);

      expect(mockRes.status).toHaveBeenCalledWith(500);
      expect(mockRes.json).toHaveBeenCalledWith(
        expect.objectContaining({
          success: false,
          error: {
            code: 'INTERNAL_ERROR',
            message: 'An unexpected error occurred',
          },
          timestamp: expect.any(String),
        })
      );
    });

    it('should format AppError properties correctly', () => {
      const err = new ValidationError('Bad details', [{ field: 'name', message: 'too short' }]);
      apiResponse.error(mockRes, err);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockRes.json).toHaveBeenCalledWith(
        expect.objectContaining({
          success: false,
          error: {
            code: 'VALIDATION_ERROR',
            message: 'Bad details',
            details: [{ field: 'name', message: 'too short' }],
          },
        })
      );
    });

    it('should format RateLimitError details correctly', () => {
      const reset = new Date();
      const err = new RateLimitError(3000, 50, 0, reset);
      apiResponse.error(mockRes, err);

      expect(mockRes.status).toHaveBeenCalledWith(429);
      expect(mockRes.json).toHaveBeenCalledWith(
        expect.objectContaining({
          success: false,
          error: {
            code: 'RATE_LIMIT_EXCEEDED',
            message: 'Rate limit exceeded',
            retryAfter: 3000,
            limit: 50,
            remaining: 0,
            resetAt: reset,
          },
        })
      );
    });
  });
});
