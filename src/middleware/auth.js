const jwt = require('jsonwebtoken');
const User = require('../models/User');
const ApiError = require('../utils/apiError');
const asyncHandler = require('../utils/asyncHandler');
const env = require('../config/env');

const requireAuth = asyncHandler(async (req, res, next) => {
  const header = req.get('authorization') || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) throw new ApiError(401, 'Authentication token is required', 'UNAUTHORIZED');
  let payload;
  try { payload = jwt.verify(token, env.JWT_ACCESS_SECRET); }
  catch { throw new ApiError(401, 'Access token is invalid or expired', 'UNAUTHORIZED'); }
  const user = await User.findById(payload.sub);
  if (!user || !user.isActive) throw new ApiError(401, 'Account is unavailable', 'UNAUTHORIZED');
  req.user = user;
  next();
});

function allowRoles(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) return next(new ApiError(403, 'Your account role cannot use this endpoint', 'FORBIDDEN'));
    next();
  };
}

module.exports = { requireAuth, allowRoles };
