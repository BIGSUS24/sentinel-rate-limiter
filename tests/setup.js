'use strict';

// Set test environment
process.env.NODE_ENV = 'test';
process.env.PORT = 3001;
process.env.JWT_SECRET = 'test-secret-key-for-jwt-signing';
process.env.DATABASE_URL = 'postgresql://test_user:test_pass@localhost:5432/test_db';
process.env.REDIS_URL = 'redis://localhost:6379';
process.env.LOG_LEVEL = 'error'; // Suppress logging in tests

// Mock winston logger to avoid console cluttering during test runs
jest.mock('../src/config/logger', () => {
  return {
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
    debug: jest.fn(),
    stream: {
      write: jest.fn(),
    },
  };
});

// Create a custom Redis mock class
class MockRedis {
  constructor() {
    this.store = new Map();
  }

  async connect() {
    return Promise.resolve();
  }

  async quit() {
    return Promise.resolve();
  }

  async ping() {
    return 'PONG';
  }

  async get(key) {
    return this.store.get(key) || null;
  }

  async set(key, value, mode, duration) {
    this.store.set(key, value);
    return 'OK';
  }

  async del(key) {
    const existed = this.store.has(key);
    this.store.delete(key);
    return existed ? 1 : 0;
  }

  async script(action, content) {
    return 'mock-sha-hash-of-script';
  }

  async evalsha(sha, numKeys, ...args) {
    // Default allowed mock response: [allowed, remaining, retryAfterMs, resetAtEpochSeconds]
    return [1, 99, 0, Date.now() + 60000];
  }

  on(event, handler) {
    if (event === 'connect') {
      setTimeout(handler, 0);
    }
  }
}

// Mock Redis client (ioredis) globally using our custom class
jest.mock('ioredis', () => {
  return jest.fn().mockImplementation(() => {
    return new MockRedis();
  });
});

// Mock PostgreSQL pool (pg) globally
jest.mock('pg', () => {
  const mClient = {
    query: jest.fn(() => Promise.resolve({ rows: [] })),
    release: jest.fn(),
  };
  const mPool = {
    connect: jest.fn(() => Promise.resolve(mClient)),
    query: jest.fn(() => Promise.resolve({ rows: [] })),
    on: jest.fn(),
    end: jest.fn(() => Promise.resolve()),
  };
  return {
    Pool: jest.fn(() => mPool),
    _mockClient: mClient,
    _mockPool: mPool,
  };
});

beforeAll(() => {
  jest.clearAllMocks();
});
