const mongoose = require('mongoose');

const contactEventSchema = new mongoose.Schema({
  vendor: { type: mongoose.Schema.Types.ObjectId, ref: 'Vendor', required: true, index: true },
  customer: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  listing: { type: mongoose.Schema.Types.ObjectId, ref: 'Listing', default: null },
  contactType: { type: String, enum: ['call', 'whatsapp', 'profileView', 'productView'], required: true },
  sourceScreen: String, message: { type: String, maxlength: 1000 }, ipAddress: String
}, { timestamps: true });

module.exports = mongoose.model('ContactEvent', contactEventSchema);
