const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const env = require('../config/env');
const User = require('../models/User');
const ApiError = require('../utils/apiError');

function signTokens(user) {
  const claims = { sub: user.id, role: user.role };
  return {
    accessToken: jwt.sign(claims, env.JWT_ACCESS_SECRET, { expiresIn: env.ACCESS_TOKEN_TTL }),
    refreshToken: jwt.sign({ sub: user.id, tokenId: crypto.randomUUID() }, env.JWT_REFRESH_SECRET, { expiresIn: env.REFRESH_TOKEN_TTL })
  };
}

async function saveRefreshToken(user, refreshToken) {
  user.refreshTokenHash = crypto.createHash('sha256').update(refreshToken).digest('hex');
  await user.save();
}

async function rotateRefreshToken(refreshToken) {
  let payload;
  try { payload = jwt.verify(refreshToken, env.JWT_REFRESH_SECRET); }
  catch { throw new ApiError(401, 'Refresh token is invalid or expired', 'UNAUTHORIZED'); }
  const user = await User.findById(payload.sub).select('+refreshTokenHash');
  if (!user || !user.refreshTokenHash) throw new ApiError(401, 'Refresh token is no longer valid', 'UNAUTHORIZED');
  const suppliedHash = crypto.createHash('sha256').update(refreshToken).digest('hex');
  if (suppliedHash !== user.refreshTokenHash) throw new ApiError(401, 'Refresh token is no longer valid', 'UNAUTHORIZED');
  const tokens = signTokens(user);
  await saveRefreshToken(user, tokens.refreshToken);
  return tokens;
}

module.exports = { signTokens, saveRefreshToken, rotateRefreshToken };
