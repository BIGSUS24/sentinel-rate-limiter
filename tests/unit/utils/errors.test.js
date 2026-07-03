'use strict';

const {
  AppError,
  NotFoundError,
  UnauthorizedError,
  ForbiddenError,
  ValidationError,
  ConflictError,
  RateLimitError,
} = require('../../../src/utils/errors');

/**
 * @fileoverview Unit tests for custom AppError classes.
 */

describe('Custom Errors', () => {
  it('AppError should set defaults', () => {
    const err = new AppError('Test error');
    expect(err.message).toBe('Test error');
    expect(err.statusCode).toBe(500);
    expect(err.code).toBe('INTERNAL_ERROR');
    expect(err.isOperational).toBe(true);
  });

  it('NotFoundError should extend AppError', () => {
    const err = new NotFoundError('User not found');
    expect(err.message).toBe('User not found');
    expect(err.statusCode).toBe(404);
    expect(err.code).toBe('NOT_FOUND');
  });

  it('UnauthorizedError should extend AppError', () => {
    const err = new UnauthorizedError();
    expect(err.message).toBe('Unauthorized');
    expect(err.statusCode).toBe(401);
    expect(err.code).toBe('UNAUTHORIZED');
  });

  it('ForbiddenError should extend AppError', () => {
    const err = new ForbiddenError();
    expect(err.message).toBe('Forbidden');
    expect(err.statusCode).toBe(403);
    expect(err.code).toBe('FORBIDDEN');
  });

  it('ValidationError should support details', () => {
    const details = [{ field: 'email', message: 'invalid email' }];
    const err = new ValidationError('Invalid input', details);
    expect(err.message).toBe('Invalid input');
    expect(err.statusCode).toBe(400);
    expect(err.code).toBe('VALIDATION_ERROR');
    expect(err.details).toEqual(details);
  });

  it('ConflictError should extend AppError', () => {
    const err = new ConflictError();
    expect(err.message).toBe('Resource already exists');
    expect(err.statusCode).toBe(409);
    expect(err.code).toBe('CONFLICT');
  });

  it('RateLimitError should store rate limit details', () => {
    const reset = new Date();
    const err = new RateLimitError(5000, 100, 0, reset);
    expect(err.message).toBe('Rate limit exceeded');
    expect(err.statusCode).toBe(429);
    expect(err.code).toBe('RATE_LIMIT_EXCEEDED');
    expect(err.retryAfter).toBe(5000);
    expect(err.limit).toBe(100);
    expect(err.remaining).toBe(0);
    expect(err.resetAt).toBe(reset);
  });
});
