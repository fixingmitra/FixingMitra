const mongoose = require('mongoose');

const sectionSchema = new mongoose.Schema({
  heading: { type: String, required: true, trim: true, minlength: 1, maxlength: 150 },
  description: { type: String, required: true, trim: true, minlength: 1, maxlength: 10_000 },
  displayOrder: { type: Number, required: true, min: 0, default: 0 }
}, { _id: false });

const contentPageSchema = new mongoose.Schema({
  contentType: { type: String, required: true, enum: ['about-us', 'privacy-policy', 'terms-and-conditions'], unique: true },
  sections: { type: [sectionSchema], default: [] }
}, { timestamps: true });

module.exports = mongoose.model('ContentPage', contentPageSchema);
