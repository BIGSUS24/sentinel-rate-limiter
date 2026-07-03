'use strict';

const {
  parsePaginationQuery,
  buildPaginationMeta,
  DEFAULT_LIMIT,
  MAX_LIMIT,
  DEFAULT_PAGE,
} = require('../../../src/utils/pagination');

/**
 * @fileoverview Unit tests for pagination utility.
 */

describe('Pagination Utility', () => {
  describe('parsePaginationQuery', () => {
    it('should parse page and limit correctly', () => {
      const parsed = parsePaginationQuery({ page: '2', limit: '15' });
      expect(parsed).toEqual({
        page: 2,
        limit: 15,
        offset: 15,
      });
    });

    it('should apply defaults for missing or invalid parameters', () => {
      const parsed = parsePaginationQuery({});
      expect(parsed).toEqual({
        page: DEFAULT_PAGE,
        limit: DEFAULT_LIMIT,
        offset: 0,
      });

      const parsedInvalid = parsePaginationQuery({ page: '-5', limit: 'invalid' });
      expect(parsedInvalid).toEqual({
        page: DEFAULT_PAGE,
        limit: DEFAULT_LIMIT,
        offset: 0,
      });
    });

    it('should clamp limit to MAX_LIMIT', () => {
      const parsed = parsePaginationQuery({ page: '1', limit: '500' });
      expect(parsed.limit).toBe(MAX_LIMIT);
    });
  });

  describe('buildPaginationMeta', () => {
    it('should calculate pages and hasNext/hasPrev correctly', () => {
      const meta = buildPaginationMeta(55, 2, 20);
      expect(meta).toEqual({
        page: 2,
        limit: 20,
        total: 55,
        totalPages: 3,
        hasNext: true,
        hasPrev: true,
      });
    });

    it('should handle zero totals correctly', () => {
      const meta = buildPaginationMeta(0, 1, 20);
      expect(meta).toEqual({
        page: 1,
        limit: 20,
        total: 0,
        totalPages: 0,
        hasNext: false,
        hasPrev: false,
      });
    });
  });
});
