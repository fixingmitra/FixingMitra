const mongoose = require('mongoose');

const listingSchema = new mongoose.Schema({
  vendor: { type: mongoose.Schema.Types.ObjectId, ref: 'Vendor', required: true, index: true },
  listingType: { type: String, enum: ['product', 'service', 'food'], required: true, index: true },
  name: { type: String, required: true, trim: true, maxlength: 100 }, category: { type: String, required: true, index: true },
  subcategory: String, description: { type: String, maxlength: 500 }, price: { type: Number, min: 0 }, originalPrice: Number,
  discount: Number, unit: String, quantity: Number, brand: String, sku: String, images: [String], isVegetarian: Boolean,
  preparationTime: String, spiceLevel: String, ingredients: [String], priceType: String, duration: String,
  isAvailable: { type: Boolean, default: true }, isActive: { type: Boolean, default: true }, isDeleted: { type: Boolean, default: false }
}, { timestamps: true });

listingSchema.index({ isActive:  1, isDeleted: 1, listingType: 1, category: 1 });
listingSchema.index({ name: 'text', category: 'text', description: 'text' });

module.exports = mongoose.model('Listing', listingSchema);
