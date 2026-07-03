'use strict';

const apiKeyService = require('../services/apiKey.service');
const { success, created, paginated } = require('../utils/apiResponse');
const { parsePaginationQuery, buildPaginationMeta } = require('../utils/pagination');

/**
 * @fileoverview API Key management controller.
 * @module controllers/apiKey
 */

/**
 * Create a new API key with the specified rate limiting settings.
 * Returns the raw key once in the response.
 *
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 * @returns {Promise<void>}
 */
async function create(req, res) {
  const result = await apiKeyService.create(req.user.id, req.body);
  created(res, result);
}

/**
 * Retrieve a paginated list of API keys belonging to the logged-in developer.
 *
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 * @returns {Promise<void>}
 */
async function list(req, res) {
  const { page, limit } = parsePaginationQuery(req.query);
  const result = await apiKeyService.list(req.user.id, { page, limit });
  paginated(res, result.keys, buildPaginationMeta(result.total, page, limit));
}

/**
 * Retrieve metadata details of a specific API key.
 *
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 * @returns {Promise<void>}
 */
async function getById(req, res) {
  const apiKey = await apiKeyService.getById(req.user.id, req.params.id);
  success(res, { apiKey });
}

/**
 * Update rate limiting settings or description of a specific API key.
 * Invalidates the Redis cache entry to apply changes instantly.
 *
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 * @returns {Promise<void>}
 */
async function update(req, res) {
  const updatedApiKey = await apiKeyService.update(req.user.id, req.params.id, req.body);
  success(res, { apiKey: updatedApiKey });
}

/**
 * Revoke/Deactivate an API key.
 * Invalidates the Redis cache entry.
 *
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 * @returns {Promise<void>}
 */
async function revoke(req, res) {
  await apiKeyService.revoke(req.user.id, req.params.id);
  success(res, { message: 'API key successfully deactivated' });
}

/**
 * Rotate an API key by generating a new key string while preserving
 * rate limiting config and historical usage stats.
 *
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 * @returns {Promise<void>}
 */
async function rotate(req, res) {
  const result = await apiKeyService.rotate(req.user.id, req.params.id);
  success(res, result);
}

module.exports = {
  create,
  list,
  getById,
  update,
  revoke,
  rotate,
};
