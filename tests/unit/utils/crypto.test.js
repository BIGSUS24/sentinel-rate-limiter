'use strict';

const cryptoUtils = require('../../../src/utils/crypto');

/**
 * @fileoverview Unit tests for crypto utilities.
 */

describe('Crypto Utilities', () => {
  describe('generateApiKey', () => {
    it('should generate an API key with correct prefix and format', () => {
      const keyInfo = cryptoUtils.generateApiKey();
      
      expect(keyInfo.raw).toBeDefined();
      expect(keyInfo.prefix).toBeDefined();
      expect(keyInfo.hash).toBeDefined();

      expect(keyInfo.raw.startsWith('sntnl_')).toBe(true);
      expect(keyInfo.prefix.length).toBe(12);
      expect(keyInfo.hash.length).toBe(64); // SHA-256 hex is 64 chars
    });

    it('should generate unique API keys', () => {
      const keyInfo1 = cryptoUtils.generateApiKey();
      const keyInfo2 = cryptoUtils.generateApiKey();

      expect(keyInfo1.raw).not.toBe(keyInfo2.raw);
      expect(keyInfo1.hash).not.toBe(keyInfo2.hash);
    });
  });

  describe('hashApiKey', () => {
    it('should generate a consistent SHA-256 hash', () => {
      const rawKey = 'sntnl_testkey12345';
      const hash1 = cryptoUtils.hashApiKey(rawKey);
      const hash2 = cryptoUtils.hashApiKey(rawKey);

      expect(hash1).toBe(hash2);
      expect(hash1.length).toBe(64);
    });
  });

  describe('timingSafeCompare', () => {
    it('should return true for identical strings', () => {
      expect(cryptoUtils.timingSafeCompare('hello', 'hello')).toBe(true);
    });

    it('should return false for different strings', () => {
      expect(cryptoUtils.timingSafeCompare('hello', 'world')).toBe(false);
    });

    it('should handle different lengths safely', () => {
      expect(cryptoUtils.timingSafeCompare('hello', 'hello-world')).toBe(false);
    });
  });
});
