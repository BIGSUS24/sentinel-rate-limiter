'use strict';

const { authenticate, optionalAuth } = require('../../../src/middleware/authenticate');
const jwt = require('jsonwebtoken');
const config = require('../../../src/config');
const { UnauthorizedError } = require('../../../src/utils/errors');

describe('Authenticate Middleware', () => {
  let mockReq;
  let mockRes;
  let nextFn;

  beforeEach(() => {
    mockReq = {
      headers: {},
    };
    mockRes = {};
    nextFn = jest.fn();
  });

  describe('authenticate', () => {
    it('should authenticate valid JWT successfully', async () => {
      const payload = { id: 'user-uuid', email: 'test@example.com', role: 'developer' };
      const token = jwt.sign(payload, config.jwt.secret);
      mockReq.headers.authorization = `Bearer ${token}`;

      await authenticate(mockReq, mockRes, nextFn);

      expect(mockReq.user).toEqual(
        expect.objectContaining({
          id: 'user-uuid',
          email: 'test@example.com',
          role: 'developer',
        })
      );
      expect(nextFn).toHaveBeenCalledWith();
    });

    it('should fail if no authorization header is present', async () => {
      await authenticate(mockReq, mockRes, nextFn);

      expect(nextFn).toHaveBeenCalledWith(expect.any(UnauthorizedError));
    });

    it('should fail if authorization is not bearer', async () => {
      mockReq.headers.authorization = 'Basic dGVzdDp0ZXN0';

      await authenticate(mockReq, mockRes, nextFn);

      expect(nextFn).toHaveBeenCalledWith(expect.any(UnauthorizedError));
    });

    it('should fail if token is expired', async () => {
      const payload = { id: 'user-uuid' };
      const token = jwt.sign(payload, config.jwt.secret, { expiresIn: '-1s' });
      mockReq.headers.authorization = `Bearer ${token}`;

      await authenticate(mockReq, mockRes, nextFn);

      expect(nextFn).toHaveBeenCalledWith(
        expect.objectContaining({
          message: 'Token has expired',
        })
      );
    });
  });

  describe('optionalAuth', () => {
    it('should proceed without user if no authorization is provided', async () => {
      await optionalAuth(mockReq, mockRes, nextFn);

      expect(mockReq.user).toBeUndefined();
      expect(nextFn).toHaveBeenCalledWith();
    });

    it('should fail if invalid token is provided in optional auth', async () => {
      mockReq.headers.authorization = 'Bearer invalid-token';

      await optionalAuth(mockReq, mockRes, nextFn);

      expect(nextFn).toHaveBeenCalledWith(expect.any(UnauthorizedError));
    });
  });
});
