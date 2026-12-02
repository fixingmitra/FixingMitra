const ApiError = require('../utils/apiError');
const env = require('../config/env');

function notFound(req, res, next) {
  next(new ApiError(404, `Route not found: ${req.method} ${req.originalUrl}`, 'NOT_FOUND'));
}

function errorHandler(error, req, res, next) { // eslint-disable-line no-unused-vars
  let statusCode = error.statusCode || 500;
  let code = error.code || 'INTERNAL_ERROR';
  let message = error.message || 'An unexpected error occurred';
  let details = error.details;

  if (error.name === 'ValidationError') {
    statusCode = 400; code = 'VALIDATION_ERROR';
    details = Object.values(error.errors).map((item) => ({ field: item.path, message: item.message }));
    message = 'Request data is invalid';
  } else if (error.code === 11000) {
    statusCode = 409; code = 'DUPLICATE_RESOURCE'; message = 'A record with this value already exists';
  } else if (error.name === 'CastError') {
    statusCode = 400; code = 'VALIDATION_ERROR'; message = 'A supplied identifier is invalid';
  } else if (error.name === 'MulterError') {
    statusCode = 400; code = 'UPLOAD_ERROR'; message = error.message;
  }

  if (statusCode >= 500) {
    console.error({ requestId: req.get('x-request-id'), method: req.method, path: req.path, error: error.message });
    message = env.NODE_ENV === 'production' ? 'An unexpected error occurred' : message;
    details = undefined;
  }
  res.status(statusCode).json({ success: false, error: { code, message, ...(details ? { details } : {}) }, timestamp: new Date().toISOString() });
}

module.exports = { notFound, errorHandler };
