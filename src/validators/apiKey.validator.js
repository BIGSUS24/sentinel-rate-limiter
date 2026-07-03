'use strict';

const Joi = require('joi');
const { ALGORITHMS } = require('../rate-limiters');

/**
 * @fileoverview Validation schemas for API key management endpoints.
 * @module validators/apiKey
 */

const createApiKey = {
  body: Joi.object({
    name: Joi.string()
      .min(2)
      .max(100)
      .required()
      .messages({
        'string.min': 'API key name must be at least 2 characters long',
        'string.max': 'API key name cannot exceed 100 characters',
        'any.required': 'API key name is required',
      }),
    algorithm: Joi.string()
      .valid(...ALGORITHMS)
      .default('token-bucket')
      .messages({
        'any.only': `Algorithm must be one of: ${ALGORITHMS.join(', ')}`,
      }),
    maxRequests: Joi.number()
      .integer()
      .min(1)
      .max(1000000)
      .default(100)
      .messages({
        'number.integer': 'Max requests must be an integer',
        'number.min': 'Max requests must be at least 1',
        'number.max': 'Max requests cannot exceed 1,000,000',
      }),
    windowSizeMs: Joi.number()
      .integer()
      .min(1000) // minimum 1 second
      .max(86400000) // maximum 24 hours
      .default(60000) // 1 minute
      .messages({
        'number.integer': 'Window size must be an integer',
        'number.min': 'Window size must be at least 1000ms (1 second)',
        'number.max': 'Window size cannot exceed 86400000ms (24 hours)',
      }),
    burstCapacity: Joi.number()
      .integer()
      .min(0)
      .max(100000)
      .default(10)
      .messages({
        'number.integer': 'Burst capacity must be an integer',
        'number.min': 'Burst capacity must be at least 0',
        'number.max': 'Burst capacity cannot exceed 100,000',
      }),
    refillRate: Joi.number()
      .min(0)
      .max(100000)
      .default(1.67) // 100 per minute (~1.67/s)
      .messages({
        'number.min': 'Refill rate cannot be negative',
        'number.max': 'Refill rate cannot exceed 100,000 tokens/sec',
      }),
    expiresAt: Joi.date()
      .greater('now')
      .allow(null)
      .optional()
      .messages({
        'date.greater': 'Expiration date must be in the future',
      }),
  }),
};

const updateApiKey = {
  params: Joi.object({
    id: Joi.string()
      .uuid()
      .required()
      .messages({
        'string.uuid': 'Invalid key ID format (must be a UUID)',
        'any.required': 'Key ID parameter is required',
      }),
  }),
  body: Joi.object({
    name: Joi.string()
      .min(2)
      .max(100)
      .optional(),
    algorithm: Joi.string()
      .valid(...ALGORITHMS)
      .optional(),
    maxRequests: Joi.number()
      .integer()
      .min(1)
      .max(1000000)
      .optional(),
    windowSizeMs: Joi.number()
      .integer()
      .min(1000)
      .max(86400000)
      .optional(),
    burstCapacity: Joi.number()
      .integer()
      .min(0)
      .max(100000)
      .optional(),
    refillRate: Joi.number()
      .min(0)
      .max(100000)
      .optional(),
    isActive: Joi.boolean()
      .optional(),
    expiresAt: Joi.date()
      .greater('now')
      .allow(null)
      .optional(),
  }).min(1).messages({
    'object.min': 'At least one field must be provided for update',
  }),
};

const getApiKey = {
  params: Joi.object({
    id: Joi.string()
      .uuid()
      .required()
      .messages({
        'string.uuid': 'Invalid key ID format (must be a UUID)',
        'any.required': 'Key ID parameter is required',
      }),
  }),
};

const listApiKeys = {
  query: Joi.object({
    page: Joi.number()
      .integer()
      .min(1)
      .default(1)
      .optional(),
    limit: Joi.number()
      .integer()
      .min(1)
      .max(100)
      .default(20)
      .optional(),
  }),
};

module.exports = {
  createApiKey,
  updateApiKey,
  getApiKey,
  listApiKeys,
};
