const Vendor = require('../models/Vendor');
const Listing = require('../models/Listing');
const Lead = require('../models/Lead');
const Category = require('../models/Category');
const ApiError = require('../utils/apiError');
const asyncHandler = require('../utils/asyncHandler');
const { success } = require('../utils/apiResponse');
const { getPagination, paginationMeta } = require('../utils/pagination');
const { encryptText, hash } = require('../utils/crypto');
const { saveFile, deleteFile, serializeListing } = require('../services/fileStorage');
const { serializeVendor } = require('../services/vendorSerializer');
const { normalizePhone } = require('../utils/phone');

const listFields = ['fullName','whatsappNumber','email','gender','address','area','city','district','state','pinCode','businessName','mainCategory','subCategories','businessDescription','yearsOfExperience','workingDays','workingHours','languagesSpoken','isAvailable','emergencyServiceAvailable','servicesOffered','serviceAreas','maxServiceDistance','priceType','minimumVisitingFee','inspectionCharges','startingServicePrice','hourlyCharges','emergencyCharges','travelCharges','shopAddress','landmark','openingTime','closingTime','isOpen24Hours','weeklyHolidays','isTemporarilyClosed','establishmentYear','sellsProducts','providesDelivery','deliveryType','deliveryRadius','deliveryAreas','minimumOrderAmount','deliveryCharges','freeDeliveryAbove','estimatedDeliveryTime'];
const imageFields = ['profilePhoto','businessLogo','businessCoverImage'];

function readArray(value) {
  if (Array.isArray(value)) return value;
  if (typeof value !== 'string') return [];
  try { const parsed = JSON.parse(value); return Array.isArray(parsed) ? parsed : value.split(',').map((part) => part.trim()).filter(Boolean); }
  catch { return value.split(',').map((part) => part.trim()).filter(Boolean); }
}

function readBoolean(value, fallback = false) {
  if (value === undefined) return fallback;
  return value === true || value === 'true' || value === '1';
}

function readLocation(body) {
  if (body.latitude === undefined && body.longitude === undefined) return null;
  if (body.latitude === undefined || body.longitude === undefined) throw new ApiError(400, 'latitude and longitude must be provided together', 'VALIDATION_ERROR');
  const latitude = Number(body.latitude);
  const longitude = Number(body.longitude);
  if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90 || !Number.isFinite(longitude) || longitude < -180 || longitude > 180) throw new ApiError(400, 'latitude or longitude is invalid', 'VALIDATION_ERROR');
  return { type: 'Point', coordinates: [longitude, latitude] };
}

exports.register = asyncHandler(async (req, res) => {
  const role = req.body.role || req.user.role;
  if (!['serviceProvider', 'shopOwner'].includes(role) || req.user.role !== role) throw new ApiError(400, 'Select the matching vendor role before registration', 'VALIDATION_ERROR');
  if (await Vendor.exists({ user: req.user.id })) throw new ApiError(409, 'This account is already registered as a vendor', 'DUPLICATE_RESOURCE');
  const required = ['fullName','address','area','city','state','pinCode','businessName','mainCategory','businessDescription'];
  const missing = required.filter((field) => !req.body[field]);
  if (missing.length) throw new ApiError(400, 'Required registration fields are missing', 'VALIDATION_ERROR', missing);
  const selectedCategory = await Category.findOne({ name: String(req.body.mainCategory).trim(), isActive: true });
  const expectedCategoryType = role === 'shopOwner' ? 'shop' : 'service';
  if (!selectedCategory || selectedCategory.categoryType !== expectedCategoryType) {
    throw new ApiError(400, 'Choose an active category created by an admin for this business type', 'VALIDATION_ERROR');
  }
  const phone = normalizePhone(req.body.mobileNumber || req.user.phone.slice(-10));
  if (phone !== req.user.phone) throw new ApiError(400, 'Vendor phone number must match the logged-in account', 'VALIDATION_ERROR');
  const aadhaar = String(req.body.aadhaarNumber || '').replace(/\D/g, '');
  if (!/^\d{12}$/.test(aadhaar)) throw new ApiError(400, 'Aadhaar number must contain 12 digits', 'VALIDATION_ERROR');
  if (!readBoolean(req.body.aadhaarConsent)) throw new ApiError(400, 'Consent is required to collect identity documents', 'VALIDATION_ERROR');
  if (!req.files?.aadhaarFrontImage?.[0] || !req.files?.aadhaarBackImage?.[0]) throw new ApiError(400, 'Both Aadhaar document images are required', 'VALIDATION_ERROR');

  const vendorId = new (require('mongoose').Types.ObjectId)();
  const payload = { _id: vendorId, user: req.user.id, role, fullName: req.body.fullName.trim(), mobileNumber: req.user.phone,
    whatsappNumber: req.body.whatsappNumber ? normalizePhone(req.body.whatsappNumber) : req.user.phone,
    email: req.body.email, gender: req.body.gender, address: req.body.address, area: req.body.area, city: req.body.city,
    district: req.body.district, state: req.body.state, pinCode: req.body.pinCode,
    location: { type: 'Point', coordinates: [Number(req.body.longitude || 0), Number(req.body.latitude || 0)] },
    businessName: req.body.businessName.trim(), mainCategory: req.body.mainCategory, subCategories: readArray(req.body.subCategories),
    businessDescription: req.body.businessDescription, aadhaarName: req.body.nameAsPerAadhaar, aadhaarEncrypted: encryptText(aadhaar),
    aadhaarHash: hash(aadhaar), aadhaarLastFour: aadhaar.slice(-4), aadhaarConsentAt: new Date(),
    isActive: true, isProfileVerified: false, verificationStatus: 'pending' };
  for (const field of listFields) if (req.body[field] !== undefined) payload[field] = req.body[field];
  for (const field of ['subCategories','workingDays','languagesSpoken','servicesOffered','serviceAreas','weeklyHolidays','deliveryAreas']) {
    if (req.body[field] !== undefined) payload[field] = readArray(req.body[field]);
  }
  for (const field of ['isAvailable','emergencyServiceAvailable','isOpen24Hours','isTemporarilyClosed','sellsProducts','providesDelivery']) {
    payload[field] = readBoolean(req.body[field], field === 'isAvailable' || field === 'sellsProducts');
  }
  for (const field of ['latitude','longitude','yearsOfExperience','maxServiceDistance','minimumVisitingFee','inspectionCharges','startingServicePrice','hourlyCharges','emergencyCharges','travelCharges','deliveryRadius','minimumOrderAmount','deliveryCharges','freeDeliveryAbove']) {
    if (req.body[field] !== undefined) { const number = Number(req.body[field]); if (!Number.isFinite(number)) throw new ApiError(400, `${field} must be a number`, 'VALIDATION_ERROR'); }
  }
  const storedFiles = [];
  let vendor;
  try {
    payload.aadhaarFrontDocument = await saveFile(req.files.aadhaarFrontImage[0], { category: 'identity-document', access: 'private', vendorId: String(vendorId), side: 'front' });
    storedFiles.push(payload.aadhaarFrontDocument);
    payload.aadhaarBackDocument = await saveFile(req.files.aadhaarBackImage[0], { category: 'identity-document', access: 'private', vendorId: String(vendorId), side: 'back' });
    storedFiles.push(payload.aadhaarBackDocument);
    for (const field of imageFields) {
      if (req.files?.[field]?.[0]) {
        payload[field] = await saveFile(req.files[field][0], { category: 'image', access: 'public', vendorId: String(vendorId), kind: field });
        storedFiles.push(payload[field]);
      }
    }
    vendor = await Vendor.create(payload);
  } catch (error) {
    await Promise.allSettled(storedFiles.map(deleteFile));
    throw error;
  }
  success(res, { vendorId: vendor.id, status: 'pending_verification', message: 'Registration successful. Your profile is under review.' }, 201);
});

exports.getProfile = asyncHandler(async (req, res) => {
  const vendor = await Vendor.findOne({ user: req.user.id }).select('+aadhaarLastFour');
  if (!vendor) throw new ApiError(404, 'Vendor profile not found', 'NOT_FOUND');
  success(res, serializeVendor(vendor, { owner: true }));
});

exports.updateProfile = asyncHandler(async (req, res) => {
  const vendor = await Vendor.findOne({ user: req.user.id });
  if (!vendor) throw new ApiError(404, 'Vendor profile not found', 'NOT_FOUND');
  const location = readLocation(req.body);
  for (const field of listFields) if (req.body[field] !== undefined) vendor[field] = req.body[field];
  if (location) vendor.location = location;
  for (const field of ['subCategories','workingDays','languagesSpoken','servicesOffered','serviceAreas','weeklyHolidays','deliveryAreas']) if (req.body[field] !== undefined) vendor[field] = readArray(req.body[field]);
  const newFiles = [];
  const oldFiles = [];
  try {
    for (const [field, files] of Object.entries(req.files || {})) {
      if (imageFields.includes(field) && files[0]) {
        const newFileId = await saveFile(files[0], { category: 'image', access: 'public', vendorId: String(vendor.id), kind: field });
        newFiles.push(newFileId);
        if (vendor[field]) oldFiles.push(vendor[field]);
        vendor[field] = newFileId;
      }
    }
    await vendor.save();
  } catch (error) {
    await Promise.allSettled(newFiles.map(deleteFile));
    throw error;
  }
  await Promise.allSettled(oldFiles.map(deleteFile));
  success(res, serializeVendor(vendor, { owner: true }));
});

exports.updateAvailability = asyncHandler(async (req, res) => {
  if (typeof req.body.isAvailable !== 'boolean') throw new ApiError(400, 'isAvailable must be a boolean', 'VALIDATION_ERROR');
  const vendor = await Vendor.findOneAndUpdate({ user: req.user.id }, { isAvailable: req.body.isAvailable }, { new: true });
  if (!vendor) throw new ApiError(404, 'Vendor profile not found', 'NOT_FOUND');
  success(res, { isAvailable: vendor.isAvailable });
});

exports.statistics = asyncHandler(async (req, res) => {
  const vendor = await Vendor.findOne({ user: req.user.id });
  if (!vendor) throw new ApiError(404, 'Vendor profile not found', 'NOT_FOUND');
  success(res, { totalLeads: vendor.totalLeads, newLeads: vendor.newLeads, contactedLeads: vendor.contactedLeads,
    completedLeads: vendor.completedLeads, profileViews: vendor.profileViews, averageRating: vendor.averageRating, totalReviews: vendor.totalReviews });
});

exports.createListing = asyncHandler(async (req, res) => {
  const vendor = await Vendor.findOne({ user: req.user.id });
  if (!vendor) throw new ApiError(404, 'Vendor profile not found', 'NOT_FOUND');
  if (!vendor.isActive || !vendor.isProfileVerified) throw new ApiError(403, 'Vendor account must be active and verified before publishing listings', 'FORBIDDEN');
  const { listingType, name, category, description } = req.body;
  if (!['product','service','food'].includes(listingType) || !name || !category) throw new ApiError(400, 'listingType, name, and category are required', 'VALIDATION_ERROR');
  const imageFiles = Array.isArray(req.files) ? req.files : (req.files?.images || []);
  if (!imageFiles.length) throw new ApiError(400, 'At least one listing image is required', 'VALIDATION_ERROR');
  const storedImages = [];
  let listing;
  try {
    for (const file of imageFiles) storedImages.push(await saveFile(file, { category: 'image', access: 'public', vendorId: String(vendor.id), kind: 'listing' }));
    listing = await Listing.create({ vendor: vendor.id, listingType, name, category, description, images: storedImages,
    price: req.body.price === undefined ? undefined : Number(req.body.price), unit: req.body.unit, quantity: req.body.quantity ? Number(req.body.quantity) : undefined,
    originalPrice: req.body.originalPrice ? Number(req.body.originalPrice) : undefined, discount: req.body.discount ? Number(req.body.discount) : undefined,
    subcategory: req.body.subcategory, brand: req.body.brand, sku: req.body.sku, isVegetarian: readBoolean(req.body.isVegetarian),
      preparationTime: req.body.preparationTime, spiceLevel: req.body.spiceLevel, ingredients: readArray(req.body.ingredients), priceType: req.body.priceType, duration: req.body.duration });
  } catch (error) {
    await Promise.allSettled(storedImages.map(deleteFile));
    throw error;
  }
  success(res, { listingId: listing.id, listing: serializeListing(listing) }, 201);
});

exports.listListings = asyncHandler(async (req, res) => {
  const vendor = await Vendor.findOne({ user: req.user.id });
  if (!vendor) throw new ApiError(404, 'Vendor profile not found', 'NOT_FOUND');
  const { page, limit, skip } = getPagination(req.query);
  const filter = { vendor: vendor.id, isDeleted: false };
  if (req.query.type) filter.listingType = req.query.type;
  if (req.query.isActive !== undefined) filter.isActive = req.query.isActive === 'true';
  const [listings, total] = await Promise.all([Listing.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit), Listing.countDocuments(filter)]);
  success(res, { listings: listings.map(serializeListing), ...paginationMeta(total, page, limit) });
});

exports.updateListing = asyncHandler(async (req, res) => {
  const vendor = await Vendor.findOne({ user: req.user.id });
  const listing = await Listing.findOne({ _id: req.params.listingId, vendor: vendor?._id, isDeleted: false });
  if (!listing) throw new ApiError(404, 'Listing not found', 'NOT_FOUND');
  const allowed = ['name','category','subcategory','description','price','originalPrice','discount','unit','quantity','brand','sku','isVegetarian','preparationTime','spiceLevel','ingredients','priceType','duration','isAvailable'];
  for (const field of allowed) if (req.body[field] !== undefined) listing[field] = req.body[field];
  const imageFiles = Array.isArray(req.files) ? req.files : (req.files?.images || []);
  if (listing.images.length + imageFiles.length > 10) throw new ApiError(400, 'A listing can have at most 10 images', 'VALIDATION_ERROR');
  const storedImages = [];
  try {
    for (const file of imageFiles) storedImages.push(await saveFile(file, { category: 'image', access: 'public', vendorId: String(vendor.id), kind: 'listing' }));
    listing.images.push(...storedImages);
    await listing.save();
  } catch (error) {
    await Promise.allSettled(storedImages.map(deleteFile));
    throw error;
  }
  success(res, serializeListing(listing));
});

exports.updateListingStatus = asyncHandler(async (req, res) => {
  if (typeof req.body.isActive !== 'boolean') throw new ApiError(400, 'isActive must be a boolean', 'VALIDATION_ERROR');
  const vendor = await Vendor.findOne({ user: req.user.id });
  const listing = await Listing.findOneAndUpdate({ _id: req.params.listingId, vendor: vendor?._id, isDeleted: false }, { isActive: req.body.isActive }, { new: true });
  if (!listing) throw new ApiError(404, 'Listing not found', 'NOT_FOUND');
  success(res, { id: listing.id, isActive: listing.isActive });
});

exports.deleteListing = asyncHandler(async (req, res) => {
  const vendor = await Vendor.findOne({ user: req.user.id });
  const listing = await Listing.findOneAndUpdate({ _id: req.params.listingId, vendor: vendor?._id, isDeleted: false }, { isDeleted: true, isActive: false });
  if (!listing) throw new ApiError(404, 'Listing not found', 'NOT_FOUND');
  res.status(204).end();
});

exports.getLeads = asyncHandler(async (req, res) => {
  const vendor = await Vendor.findOne({ user: req.user.id });
  if (!vendor) throw new ApiError(404, 'Vendor profile not found', 'NOT_FOUND');
  const { page, limit, skip } = getPagination(req.query);
  const filter = { vendor: vendor.id };
  if (req.query.status) filter.status = req.query.status;
  if (req.query.type) filter.contactType = req.query.type;
  const [leads, total, counts] = await Promise.all([
    Lead.find(filter).populate('customer', 'name phone').populate('listing', 'name category').sort({ createdAt: -1 }).skip(skip).limit(limit),
    Lead.countDocuments(filter),
    Lead.aggregate([{ $match: { vendor: vendor._id } }, { $group: { _id: '$status', count: { $sum: 1 } } }])
  ]);
  const countMap = Object.fromEntries(counts.map((item) => [item._id, item.count]));
  success(res, { leads, ...paginationMeta(total, page, limit), newCount: countMap.newLead || 0, contactedCount: countMap.contacted || 0, completedCount: countMap.completed || 0 });
});

exports.getLead = asyncHandler(async (req, res) => {
  const vendor = await Vendor.findOne({ user: req.user.id });
  const lead = await Lead.findOne({ _id: req.params.leadId, vendor: vendor?._id }).populate('customer', 'name phone').populate('listing');
  if (!lead) throw new ApiError(404, 'Lead not found', 'NOT_FOUND');
  success(res, lead);
});

exports.updateLeadStatus = asyncHandler(async (req, res) => {
  const { status, notes } = req.body;
  if (!['contacted','completed','cancelled'].includes(status)) throw new ApiError(400, 'Status must be contacted, completed, or cancelled', 'VALIDATION_ERROR');
  const vendor = await Vendor.findOne({ user: req.user.id });
  const lead = await Lead.findOne({ _id: req.params.leadId, vendor: vendor?._id });
  if (!lead) throw new ApiError(404, 'Lead not found', 'NOT_FOUND');
  const prior = lead.status;
  lead.status = status;
  if (notes !== undefined) lead.notes = notes;
  if (status === 'contacted') lead.contactedAt = new Date();
  if (status === 'completed') lead.completedAt = new Date();
  await lead.save();
  if (prior !== status) {
    if (prior === 'newLead') vendor.newLeads = Math.max(0, vendor.newLeads - 1);
    if (status === 'newLead') vendor.newLeads += 1;
    if (prior === 'contacted') vendor.contactedLeads = Math.max(0, vendor.contactedLeads - 1);
    if (status === 'contacted') vendor.contactedLeads += 1;
    if (prior === 'completed') vendor.completedLeads = Math.max(0, vendor.completedLeads - 1);
    if (status === 'completed') vendor.completedLeads += 1;
    await vendor.save();
  }
  success(res, { success: true, lead });
});
