const bcrypt = require('bcryptjs');
const OtpCode = require('../models/OtpCode');
const User = require('../models/User');
const ApiError = require('../utils/apiError');
const asyncHandler = require('../utils/asyncHandler');
const { success } = require('../utils/apiResponse');
const { normalizePhone } = require('../utils/phone');
const env = require('../config/env');
const otpService = require('../services/otpService');
const tokenService = require('../services/tokenService');

async function requestOtp(phone) {
  const code = otpService.createOtp();
  const codeHash = await bcrypt.hash(code, 10);
  await OtpCode.deleteMany({ phone, consumedAt: null });
  await OtpCode.create({ phone, codeHash, expiresAt: new Date(Date.now() + env.OTP_TTL_MINUTES * 60_000) });
  await otpService.deliverOtp(phone, code);
}

exports.login = asyncHandler(async (req, res) => {
  const phone = normalizePhone(req.body.phone, req.body.countryCode || '+91');
  await requestOtp(phone);
  success(res, { message: 'OTP sent successfully', otpExpiresAt: new Date(Date.now() + env.OTP_TTL_MINUTES * 60_000) });
});

exports.resendOtp = exports.login;

exports.verifyOtp = asyncHandler(async (req, res) => {
  const phone = normalizePhone(req.body.phone, req.body.countryCode || '+91');
  const record = await OtpCode.findOne({ phone, consumedAt: null }).sort({ createdAt: -1 });
  if (!record || record.expiresAt <= new Date()) throw new ApiError(401, 'OTP has expired. Request a new one.', 'OTP_EXPIRED');
  if (record.attempts >= 5) throw new ApiError(429, 'Too many incorrect OTP attempts', 'RATE_LIMITED');
  const valid = await bcrypt.compare(String(req.body.otp || ''), record.codeHash);
  if (!valid) {
    record.attempts += 1;
    await record.save();
    throw new ApiError(400, 'OTP is invalid', 'INVALID_OTP');
  }
  const consumed = await OtpCode.findOneAndUpdate(
    { _id: record.id, consumedAt: null, expiresAt: { $gt: new Date() } },
    { $set: { consumedAt: new Date() } },
    { new: true }
  );
  if (!consumed) throw new ApiError(401, 'OTP has expired or was already used', 'OTP_EXPIRED');
  let user = await User.findOne({ phone });
  const isNewUser = !user;
  if (!user) user = await User.create({ phone, countryCode: req.body.countryCode || '+91' });
  const tokens = tokenService.signTokens(user);
  await tokenService.saveRefreshToken(user, tokens.refreshToken);
  success(res, { ...tokens, user: { id: user.id, phone: user.phone, role: user.role || 'user', isNewUser } });
});

exports.refreshToken = asyncHandler(async (req, res) => success(res, await tokenService.rotateRefreshToken(req.body.refreshToken)));

exports.logout = asyncHandler(async (req, res) => {
  req.user.refreshTokenHash = undefined;
  await req.user.save();
  success(res, { message: 'Logged out successfully' });
});

exports.selectRole = asyncHandler(async (req, res) => {
  const { role } = req.body;
  if (!['user', 'serviceProvider', 'shopOwner'].includes(role)) throw new ApiError(400, 'Role must be user, serviceProvider, or shopOwner', 'VALIDATION_ERROR');
  if (req.user.role && req.user.role !== role) throw new ApiError(409, 'Role cannot be changed after it has been selected', 'ROLE_ALREADY_SELECTED');
  req.user.role = role;
  await req.user.save();
  success(res, { id: req.user.id, role: req.user.role });
});
