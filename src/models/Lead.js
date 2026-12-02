const mongoose = require('mongoose');

const leadSchema = new mongoose.Schema({
  vendor: { type: mongoose.Schema.Types.ObjectId, ref: 'Vendor', required: true, index: true },
  customer: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  listing: { type: mongoose.Schema.Types.ObjectId, ref: 'Listing', default: null },
  contactType: { type: String, enum: ['call', 'whatsapp', 'profileView', 'productView'], required: true },
  status: { type: String, enum: ['newLead', 'contacted', 'completed', 'cancelled'], default: 'newLead', index: true },
  sourceScreen: String, message: { type: String, maxlength: 1000 }, notes: { type: String, maxlength: 1000 },
  contactedAt: Date, completedAt: Date
}, { timestamps: true });

leadSchema.index({ vendor: 1, createdAt: -1 });
module.exports = mongoose.model('Lead', leadSchema);
