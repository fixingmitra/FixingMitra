const mongoose = require('mongoose');

const emailVerificationOtpSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  email: { type: String, required: true, lowercase: true, trim: true, index: true },
  codeHash: { type: String, required: true },
  expiresAt: { type: Date, required: true, index: { expires: 0 } },
  attempts: { type: Number, default: 0, min: 0, max: 5 },
  consumedAt: Date
}, { timestamps: true });

emailVerificationOtpSchema.index({ user: 1, email: 1, consumedAt: 1, createdAt: -1 });

module.exports = mongoose.model('EmailVerificationOtp', emailVerificationOtpSchema);
