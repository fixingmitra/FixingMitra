const mongoose = require('mongoose');

const userSchema = new mongoose.Schema({
  phone: { type: String, required: true, unique: true, index: true },
  countryCode: { type: String, default: '+91' },
  name: { type: String, trim: true, maxlength: 100 },
  email: { type: String, lowercase: true, trim: true, maxlength: 254 },
  role: { type: String, enum: ['user', 'serviceProvider', 'shopOwner'], default: null },
  refreshTokenHash: { type: String, select: false },
  isActive: { type: Boolean, default: true }
}, { timestamps: true });

module.exports = mongoose.model('User', userSchema);
