const ApiError = require('../utils/ApiError');

/**
 * Validates req[part] against a Zod schema, replacing it with the parsed
 * (and coerced/defaulted) value so controllers can trust the shape.
 */
function validate(schema, part = 'body') {
  return (req, res, next) => {
    const result = schema.safeParse(req[part]);
    if (!result.success) {
      const details = result.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message }));
      return next(ApiError.badRequest('Validation failed', details));
    }
    req[part] = result.data;
    next();
  };
}

module.exports = validate;
