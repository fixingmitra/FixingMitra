const mongoose = require('mongoose');

const vendorSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true, index: true },
  role: { type: String, enum: ['serviceProvider', 'shopOwner'], required: true },
  fullName: { type: String, required: true, trim: true, maxlength: 100 }, mobileNumber: { type: String, required: true },
  whatsappNumber: String, email: String, gender: { type: String, enum: ['Male', 'Female', 'Other'] },
  address: { type: String, required: true }, area: { type: String, required: true }, city: { type: String, required: true },
  district: String, state: { type: String, required: true }, pinCode: { type: String, required: true },
  location: { type: { type: String, enum: ['Point'], default: 'Point' }, coordinates: { type: [Number], default: [0, 0] } },
  profilePhoto: String, businessName: { type: String, required: true, trim: true }, mainCategory: { type: String, required: true, index: true },
  subCategories: [String], businessDescription: { type: String, maxlength: 500 }, businessLogo: String, businessCoverImage: String,
  yearsOfExperience: Number, workingDays: [String], workingHours: String, languagesSpoken: [String], isAvailable: { type: Boolean, default: true },
  emergencyServiceAvailable: { type: Boolean, default: false }, servicesOffered: [String], serviceAreas: [String], maxServiceDistance: Number,
  priceType: { type: String, enum: ['fixed', 'starting_from', 'depends_on_work'] }, minimumVisitingFee: Number, inspectionCharges: Number,
  startingServicePrice: Number, hourlyCharges: Number, emergencyCharges: Number, travelCharges: Number,
  shopAddress: String, landmark: String, openingTime: String, closingTime: String, isOpen24Hours: { type: Boolean, default: false },
  weeklyHolidays: [String], isTemporarilyClosed: { type: Boolean, default: false }, establishmentYear: String,
  sellsProducts: { type: Boolean, default: true }, providesDelivery: { type: Boolean, default: false }, deliveryType: String,
  deliveryRadius: Number, deliveryAreas: [String], minimumOrderAmount: Number, deliveryCharges: Number, freeDeliveryAbove: Number,
  estimatedDeliveryTime: String,
  aadhaarName: { type: String, select: false }, aadhaarEncrypted: { type: String, select: false }, aadhaarHash: { type: String, select: false },
  aadhaarLastFour: { type: String, select: false }, aadhaarFrontDocument: { type: String, select: false }, aadhaarBackDocument: { type: String, select: false },
  aadhaarConsentAt: Date, verificationStatus: { type: String, enum: ['pending', 'approved', 'rejected'], default: 'pending' },
  verificationNotes: { type: String, select: false }, isAadhaarVerified: { type: Boolean, default: false },
  isActive: { type: Boolean, default: true }, isProfileVerified: { type: Boolean, default: false },
  totalLeads: { type: Number, default: 0 }, newLeads: { type: Number, default: 0 }, contactedLeads: { type: Number, default: 0 },
  completedLeads: { type: Number, default: 0 }, profileViews: { type: Number, default: 0 }, averageRating: { type: Number, default: 0 },
  totalReviews: { type: Number, default: 0 }
}, { timestamps: true, minimize: false });

vendorSchema.index({ location: '2dsphere' });
vendorSchema.index({ isActive: 1, isProfileVerified: 1, mainCategory: 1 });
vendorSchema.index({ businessName: 'text', fullName: 'text', mainCategory: 'text', subCategories: 'text' });

module.exports = mongoose.model('Vendor', vendorSchema);
