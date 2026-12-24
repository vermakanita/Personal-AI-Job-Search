const env = require('../config/env');

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  const statusCode = err.isApiError ? err.statusCode : err.name === 'ValidationError' ? 400 : 500;
  const message = statusCode === 500 && env.NODE_ENV === 'production' ? 'Internal server error' : err.message;

  if (statusCode === 500) {
    console.error('[error]', err);
  }

  res.status(statusCode).json({
    success: false,
    error: {
      message,
      details: err.details,
    },
  });
}

module.exports = errorHandler;
