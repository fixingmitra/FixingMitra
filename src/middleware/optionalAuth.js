const jwt = require('jsonwebtoken');
const User = require('../models/User');
const env = require('../config/env');

async function optionalAuth(req, res, next) {
  try {
    const header = req.get('authorization') || '';
    if (header.startsWith('Bearer ')) {
      const payload = jwt.verify(header.slice(7), env.JWT_ACCESS_SECRET);
      req.user = await User.findById(payload.sub);
    }
  } catch { /* Public routes continue without an invalid optional token. */ }
  next();
}

module.exports = { optionalAuth };
