'use strict';

/**
 * @fileoverview Request validation middleware using Joi.
 * Validates request body, query params, and route parameters against
 * specified Joi schemas. Sanitizes properties by stripping unregistered fields.
 * @module middleware/validator
 */

const { ValidationError } = require('../utils/errors');

/**
 * Express middleware generator for validating request parameters against a Joi schema.
 * Supports validation for `body`, `query`, and `params`.
 *
 * @param {Object} schemas - Schema configuration object
 * @param {import('joi').Schema} [schemas.body] - Joi schema for request body validation
 * @param {import('joi').Schema} [schemas.query] - Joi schema for query string validation
 * @param {import('joi').Schema} [schemas.params] - Joi schema for URL route parameter validation
 * @returns {import('express').RequestHandler} Express middleware
 */
function validate(schemas) {
  return (req, res, next) => {
    const errors = [];

    // Validate body, query, and params if a schema is defined for them
    for (const source of ['body', 'query', 'params']) {
      const schema = schemas[source];
      if (schema) {
        const { error, value } = schema.validate(req[source], {
          abortEarly: false,     // Return all errors, not just the first one
          stripUnknown: true,    // Remove properties that are not specified in the schema
          allowUnknown: false,   // Do not allow unspecified properties
        });

        if (error) {
          error.details.forEach((detail) => {
            errors.push({
              field: detail.path.join('.'),
              message: detail.message,
              source: source,
            });
          });
        } else {
          // Replace raw input with validated and sanitized input
          req[source] = value;
        }
      }
    }

    if (errors.length > 0) {
      return next(new ValidationError('Validation failed', errors));
    }

    next();
  };
}

module.exports = validate;
