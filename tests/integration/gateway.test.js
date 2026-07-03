'use strict';

const request = require('supertest');
const app = require('../../src/app');
const { pool } = require('../../src/config/database');
const { redis } = require('../../src/config/redis');

/**
 * @fileoverview Integration tests for HTTP gateway and routing.
 */

describe('HTTP Gateway Integration', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('GET /api/v1/health', () => {
    it('should return 200 with ok status', async () => {
      const res = await request(app)
        .get('/api/v1/health')
        .expect('Content-Type', /json/)
        .expect(200);

      expect(res.body.success).toBe(true);
      expect(res.body.data.status).toBe('ok');
      expect(res.body.data.uptimeSeconds).toBeDefined();
    });
  });

  describe('GET /api/v1/health/ready', () => {
    it('should return 200 ready when backing services are up', async () => {
      // Mock PG pool query to succeed
      jest.spyOn(pool, 'query').mockResolvedValue({ rows: [{ ok: 1 }] });
      // Mock Redis ping to succeed
      jest.spyOn(redis, 'ping').mockResolvedValue('PONG');

      const res = await request(app)
        .get('/api/v1/health/ready')
        .expect(200);

      expect(res.body.success).toBe(true);
      expect(res.body.data.status).toBe('ready');
      expect(res.body.data.services.postgres).toBe('up');
      expect(res.body.data.services.redis).toBe('up');
    });

    it('should return 503 service unavailable if PG is down', async () => {
      jest.spyOn(pool, 'query').mockRejectedValue(new Error('PG connection timeout'));
      jest.spyOn(redis, 'ping').mockResolvedValue('PONG');

      const res = await request(app)
        .get('/api/v1/health/ready')
        .expect(503);

      expect(res.body.success).toBe(false);
      expect(res.body.error.code).toBe('SERVICE_UNAVAILABLE');
      expect(res.body.error.details.postgres).toBe('down');
      expect(res.body.error.details.redis).toBe('up');
    });
  });

  describe('Gateway Protection Middleware', () => {
    it('should block requests to gateway without API key', async () => {
      const res = await request(app)
        .get('/api/v1/gateway/ping')
        .expect(401);

      expect(res.body.success).toBe(false);
      expect(res.body.error.code).toBe('UNAUTHORIZED');
      expect(res.body.error.message).toContain('API key is required');
    });
  });
});
