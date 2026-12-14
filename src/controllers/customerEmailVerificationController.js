const bcrypt = require('bcryptjs');
const EmailVerificationOtp = require('../models/EmailVerificationOtp');
const User = require('../models/User');
const ApiError = require('../utils/apiError');
const asyncHandler = require('../utils/asyncHandler');
const { success } = require('../utils/apiResponse');
const env = require('../config/env');
const { createEmailOtp, deliverEmailOtp } = require('../services/emailOtpService');

const MAX_ATTEMPTS = 5;

function validateEmail(email) {
  if (typeof email !== 'string') throw new ApiError(400, 'email is required and must be a string', 'VALIDATION_ERROR');
  const normalized = email.trim().toLowerCase();
  if (normalized.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) {
    throw new ApiError(400, 'email must be a valid email address', 'VALIDATION_ERROR');
  }
  return normalized;
}

function assertOwnEmail(email, user) {
  if (!user.email || email !== user.email.trim().toLowerCase()) {
    throw new ApiError(400, 'email must match the email saved on your account', 'EMAIL_MISMATCH');
  }
}

exports.requestEmailOtp = asyncHandler(async (req, res) => {
  const body = req.body || {};
  if (Object.keys(body).some((field) => field !== 'email')) throw new ApiError(400, 'Only the email field is accepted', 'VALIDATION_ERROR');
  const email = validateEmail(body.email);
  assertOwnEmail(email, req.user);
  if (req.user.isEmailVerified) throw new ApiError(409, 'This email is already verified', 'EMAIL_ALREADY_VERIFIED');
  if (await User.exists({ email, _id: { $ne: req.user.id } })) throw new ApiError(409, 'This email is already associated with another account', 'EMAIL_IN_USE');

  const code = createEmailOtp();
  const codeHash = await bcrypt.hash(code, 10);
  const expiresAt = new Date(Date.now() + env.OTP_TTL_MINUTES * 60_000);
  await EmailVerificationOtp.deleteMany({ user: req.user.id, consumedAt: null });
  const record = await EmailVerificationOtp.create({ user: req.user.id, email, codeHash, expiresAt });
  try {
    await deliverEmailOtp(email, code, expiresAt);
  } catch (error) {
    await EmailVerificationOtp.deleteOne({ _id: record.id });
    throw error;
  }
  success(res, { message: 'Email verification code sent', email, expiresAt });
});

exports.verifyEmailOtp = asyncHandler(async (req, res) => {
  const body = req.body || {};
  if (Object.keys(body).some((field) => !['email', 'otp'].includes(field))) throw new ApiError(400, 'Only email and otp fields are accepted', 'VALIDATION_ERROR');
  const email = validateEmail(body.email);
  assertOwnEmail(email, req.user);
  if (typeof body.otp !== 'string' || !/^\d{6}$/.test(body.otp)) throw new ApiError(400, 'otp must be a 6-digit string', 'VALIDATION_ERROR');
  if (req.user.isEmailVerified) {
    success(res, { message: 'Email already verified', email, isEmailVerified: true });
    return;
  }

  const record = await EmailVerificationOtp.findOne({ user: req.user.id, email, consumedAt: null }).sort({ createdAt: -1 });
  if (!record || record.expiresAt <= new Date()) throw new ApiError(401, 'Email verification code is missing or expired; request a new one', 'OTP_EXPIRED');
  if (record.attempts >= MAX_ATTEMPTS) throw new ApiError(429, 'Too many incorrect verification attempts; request a new code', 'RATE_LIMITED');

  const valid = await bcrypt.compare(body.otp, record.codeHash);
  if (!valid) {
    const attempt = await EmailVerificationOtp.findOneAndUpdate(
      { _id: record.id, consumedAt: null, attempts: { $lt: MAX_ATTEMPTS }, expiresAt: { $gt: new Date() } },
      { $inc: { attempts: 1 } },
      { new: true }
    );
    if (!attempt) throw new ApiError(429, 'Too many incorrect verification attempts; request a new code', 'RATE_LIMITED');
    throw new ApiError(400, 'Email verification code is invalid', 'INVALID_OTP');
  }

  const user = await User.findOneAndUpdate(
    { _id: req.user.id, email, isEmailVerified: { $ne: true } },
    { $set: { isEmailVerified: true } },
    { new: true, runValidators: true }
  );
  if (!user) {
    const current = await User.findById(req.user.id);
    if (!current || current.email !== email) throw new ApiError(409, 'The account email changed before verification completed', 'EMAIL_CHANGED');
    if (!current.isEmailVerified) throw new ApiError(409, 'Email verification could not be saved; please retry', 'VERIFICATION_SAVE_FAILED');
  }

  const consumed = await EmailVerificationOtp.findOneAndUpdate(
    { _id: record.id, user: req.user.id, email, consumedAt: null, expiresAt: { $gt: new Date() }, attempts: { $lt: MAX_ATTEMPTS } },
    { $set: { consumedAt: new Date() } },
    { new: true }
  );
  if (!consumed) {
    const current = await User.findById(req.user.id);
    if (!current || current.email !== email || !current.isEmailVerified) throw new ApiError(401, 'Email verification code has expired or was already used', 'OTP_EXPIRED');
  }
  success(res, { message: 'Email verified successfully', email, isEmailVerified: true });
});
