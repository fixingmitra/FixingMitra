const ApiError = require('../utils/apiError');
const env = require('../config/env');

function requireAdmin(req, res, next) {
  if (!env.ADMIN_API_KEY || req.get('x-admin-api-key') !== env.ADMIN_API_KEY) {
    return next(new ApiError(403, 'Admin access is not configured or the key is invalid', 'FORBIDDEN'));
  }
  next();
}

module.exports = requireAdmin;
