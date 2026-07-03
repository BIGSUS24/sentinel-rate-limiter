'use strict';

const { errorHandler, notFoundHandler } = require('../../../src/middleware/errorHandler');
const { AppError, RateLimitError } = require('../../../src/utils/errors');
const config = require('../../../src/config');

describe('ErrorHandler Middleware', () => {
  let mockReq;
  let mockRes;
  let nextFn;

  beforeEach(() => {
    mockReq = {
      originalUrl: '/test',
      method: 'GET',
      id: 'req-123',
    };
    mockRes = {
      headersSent: false,
      status: jest.fn().mockReturnThis(),
      json: jest.fn().mockReturnThis(),
      setHeader: jest.fn(),
    };
    nextFn = jest.fn();
    jest.clearAllMocks();
  });

  it('should format operational AppError correctly', () => {
    const err = new AppError('Resource missing', 404, 'NOT_FOUND');
    errorHandler(err, mockReq, mockRes, nextFn);

    expect(mockRes.status).toHaveBeenCalledWith(404);
    expect(mockRes.json).toHaveBeenCalledWith(
      expect.objectContaining({
        success: false,
        error: expect.objectContaining({
          code: 'NOT_FOUND',
          message: 'Resource missing',
        }),
      })
    );
  });

  it('should handle RateLimitError specifically and set Retry-After header', () => {
    const reset = new Date();
    const err = new RateLimitError(5000, 100, 0, reset);
    errorHandler(err, mockReq, mockRes, nextFn);

    expect(mockRes.setHeader).toHaveBeenCalledWith('Retry-After', 5);
    expect(mockRes.status).toHaveBeenCalledWith(429);
  });

  it('should handle Joi ValidationError mapping to 400', () => {
    const err = new Error('Validation failed');
    err.name = 'ValidationError';
    err.details = [{ path: ['name'], message: 'name is required' }];

    errorHandler(err, mockReq, mockRes, nextFn);

    expect(mockRes.status).toHaveBeenCalledWith(400);
    expect(mockRes.json).toHaveBeenCalledWith(
      expect.objectContaining({
        success: false,
        error: expect.objectContaining({
          code: 'VALIDATION_ERROR',
          details: [{ field: 'name', message: 'name is required' }],
        }),
      })
    );
  });

  it('should handle JWT expiration correctly', () => {
    const err = new Error('jwt expired');
    err.name = 'TokenExpiredError';

    errorHandler(err, mockReq, mockRes, nextFn);

    expect(mockRes.status).toHaveBeenCalledWith(401);
  });

  it('should return 500 for unhandled programming errors', () => {
    const err = new Error('Database crash!');
    errorHandler(err, mockReq, mockRes, nextFn);

    expect(mockRes.status).toHaveBeenCalledWith(500);
    expect(mockRes.json).toHaveBeenCalledWith(
      expect.objectContaining({
        success: false,
        error: expect.objectContaining({
          code: 'INTERNAL_ERROR',
          message: 'An unexpected error occurred',
        }),
      })
    );
  });

  it('should do nothing if headers are already sent', () => {
    mockRes.headersSent = true;
    const err = new Error('Late error');
    errorHandler(err, mockReq, mockRes, nextFn);

    expect(mockRes.status).not.toHaveBeenCalled();
    expect(mockRes.json).not.toHaveBeenCalled();
  });

  describe('notFoundHandler', () => {
    it('should respond with 404 NOT_FOUND', () => {
      notFoundHandler(mockReq, mockRes);

      expect(mockRes.status).toHaveBeenCalledWith(404);
      expect(mockRes.json).toHaveBeenCalledWith(
        expect.objectContaining({
          success: false,
          error: expect.objectContaining({
            code: 'NOT_FOUND',
            message: 'Cannot GET /test',
          }),
        })
      );
    });
  });
});
