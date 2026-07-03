'use strict';

const Joi = require('joi');

/**
 * @fileoverview Validation schemas for analytics and reporting endpoints.
 * @module validators/analytics
 */

const getUsage = {
  query: Joi.object({
    startDate: Joi.date()
      .iso()
      .optional()
      .messages({
        'date.format': 'Start date must be in ISO 8601 format (YYYY-MM-DDTHH:mm:ssZ)',
      }),
    endDate: Joi.date()
      .iso()
      .optional()
      .greater(Joi.ref('startDate'))
      .messages({
        'date.format': 'End date must be in ISO 8601 format (YYYY-MM-DDTHH:mm:ssZ)',
        'date.greater': 'End date must be after start date',
      }),
  }),
};

const getKeyUsage = {
  params: Joi.object({
    keyId: Joi.string()
      .uuid()
      .required()
      .messages({
        'string.uuid': 'Invalid key ID format (must be a UUID)',
        'any.required': 'Key ID parameter is required',
      }),
  }),
  query: Joi.object({
    startDate: Joi.date()
      .iso()
      .optional(),
    endDate: Joi.date()
      .iso()
      .optional()
      .greater(Joi.ref('startDate')),
  }),
};

const getTopEndpoints = {
  query: Joi.object({
    limit: Joi.number()
      .integer()
      .min(1)
      .max(50)
      .default(10)
      .optional(),
    startDate: Joi.date()
      .iso()
      .optional(),
    endDate: Joi.date()
      .iso()
      .optional()
      .greater(Joi.ref('startDate')),
  }),
};

const getRateLimitHits = {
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
    startDate: Joi.date()
      .iso()
      .optional(),
    endDate: Joi.date()
      .iso()
      .optional()
      .greater(Joi.ref('startDate')),
  }),
};

module.exports = {
  getUsage,
  getKeyUsage,
  getTopEndpoints,
  getRateLimitHits,
};
