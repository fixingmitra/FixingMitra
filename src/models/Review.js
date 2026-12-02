const mongoose = require('mongoose');

const reviewSchema = new mongoose.Schema({
  vendor: { type: mongoose.Schema.Types.ObjectId, ref: 'Vendor', required: true, index: true },
  listing: { type: mongoose.Schema.Types.ObjectId, ref: 'Listing', default: null },
  customer: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  rating: { type: Number, required: true, min: 0.5, max: 5 }, comment: { type: String, maxlength: 1000 }, images: [String], isVisible: { type: Boolean, default: true }
}, { timestamps: true });

reviewSchema.index({ vendor: 1, listing: 1, customer: 1 }, { unique: true });
module.exports = mongoose.model('Review', reviewSchema);
