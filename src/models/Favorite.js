const mongoose = require('mongoose');

const favoriteSchema = new mongoose.Schema({
  customer: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  vendor: { type: mongoose.Schema.Types.ObjectId, ref: 'Vendor', required: true }
}, { timestamps: true });

favoriteSchema.index({ customer: 1, vendor: 1 }, { unique: true });
module.exports = mongoose.model('Favorite', favoriteSchema);
