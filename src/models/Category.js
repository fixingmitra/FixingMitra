const mongoose = require('mongoose');

const categorySchema = new mongoose.Schema({
  name: { type: String, required: true, unique: true }, slug: { type: String, required: true, unique: true },
  icon: String, image: { type: String, trim: true, maxlength: 500 }, groupName: String, categoryType: { type: String, enum: ['service', 'shop'], required: true }, isActive: { type: Boolean, default: true }
}, { timestamps: true });

module.exports = mongoose.model('Category', categorySchema);
