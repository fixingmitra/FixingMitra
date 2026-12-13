const mongoose = require('mongoose');

const jobPostTypeSchema = new mongoose.Schema({
  name: { type: String, required: true, unique: true, trim: true, maxlength: 80 },
  slug: { type: String, required: true, unique: true, trim: true, lowercase: true },
  description: { type: String, trim: true, maxlength: 300 },
  isActive: { type: Boolean, default: true }
}, { timestamps: true });

module.exports = mongoose.model('JobPostType', jobPostTypeSchema);
