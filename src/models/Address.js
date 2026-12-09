const mongoose = require('mongoose');

const addressSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  latitude: { type: Number, required: true, min: -90, max: 90 },
  longitude: { type: Number, required: true, min: -180, max: 180 },
  fullAddress: { type: String, required: true, trim: true, minlength: 3, maxlength: 500 },
  isActive: { type: Boolean, default: false }
}, { timestamps: true });

addressSchema.index({ user: 1, createdAt: -1 });
addressSchema.index({ user: 1, isActive: 1 }, { unique: true, partialFilterExpression: { isActive: true } });

module.exports = mongoose.model('Address', addressSchema);
