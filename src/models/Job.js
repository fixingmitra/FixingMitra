const mongoose = require('mongoose');

const jobSchema = new mongoose.Schema({
  vendor: { type: mongoose.Schema.Types.ObjectId, ref: 'Vendor', required: true, index: true },
  postName: { type: String, required: true, trim: true, maxlength: 120 },
  description: { type: String, required: true, trim: true, maxlength: 5000 },
  vendorBusinessName: { type: String, required: true, trim: true, maxlength: 150 },
  salaryMin: { type: Number, min: 0 },
  salaryMax: { type: Number, min: 0 },
  salaryCurrency: { type: String, trim: true, uppercase: true, default: 'INR', maxlength: 3 },
  postType: { type: mongoose.Schema.Types.ObjectId, ref: 'JobPostType', required: true, index: true },
  vendorMobileNumber: { type: String, required: true, trim: true },
  whatsappNumber: { type: String, trim: true },
  isFavorite: { type: Boolean, default: false, index: true },
  image: { type: String, default: null },
  validTill: { type: Date, index: true },
  validUntil: { type: Date, required: true, index: true },
  isActive: { type: Boolean, default: true, index: true },
  email: { type: String, trim: true, lowercase: true, maxlength: 254 },
  isDeleted: { type: Boolean, default: false, index: true }
}, { timestamps: true });

jobSchema.index({ vendor: 1, isDeleted: 1, createdAt: -1 });
jobSchema.index({ postName: 'text', description: 'text', vendorBusinessName: 'text' });

module.exports = mongoose.model('Job', jobSchema);
