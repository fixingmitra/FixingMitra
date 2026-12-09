const Vendor = require('../models/Vendor');
const ApiError = require('../utils/apiError');
const asyncHandler = require('../utils/asyncHandler');
const { success } = require('../utils/apiResponse');
const { sendFile } = require('../services/fileStorage');
const User = require('../models/User');
const Review = require('../models/Review');
const Category = require('../models/Category');
const Lead = require('../models/Lead');
const { getPagination, paginationMeta } = require('../utils/pagination');
const mongoose = require('mongoose');
const Listing = require('../models/Listing');
const { normalizePhone } = require('../utils/phone');
const { saveFile, deleteFile, serializeListing } = require('../services/fileStorage');

exports.dashboard = asyncHandler(async (req, res) => {
  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const sixMonths = new Date(now.getFullYear(), now.getMonth() - 5, 1);
  const [totalCustomers, totalVendors, verifiedVendors, pendingVendors, totalReviews, visibleReviews, totalCategories,
    newCustomersThisMonth, totalLeads, recentVendors, signups] = await Promise.all([
    User.countDocuments({ role: 'user' }), Vendor.countDocuments(), Vendor.countDocuments({ verificationStatus: 'approved' }),
    Vendor.countDocuments({ verificationStatus: 'pending' }), Review.countDocuments(), Review.countDocuments({ isVisible: true }),
    Category.countDocuments(), User.countDocuments({ role: 'user', createdAt: { $gte: monthStart } }), Lead.countDocuments(),
    Vendor.find().sort({ createdAt: -1 }).limit(5).select('businessName fullName mainCategory city state verificationStatus createdAt'),
    User.aggregate([{ $match: { role: 'user', createdAt: { $gte: sixMonths } } }, { $group: { _id: { year: { $year: '$createdAt' }, month: { $month: '$createdAt' } }, total: { $sum: 1 } } }])
  ]);
  const byMonth = new Map(signups.map((x) => [`${x._id.year}-${x._id.month}`, x.total]));
  const monthlySignups = Array.from({ length: 6 }, (_, i) => { const d = new Date(sixMonths.getFullYear(), sixMonths.getMonth() + i, 1); const month = d.getMonth() + 1; return { month: `${d.getFullYear()}-${month}`, label: d.toLocaleString('en', { month: 'short' }), total: byMonth.get(`${d.getFullYear()}-${month}`) || 0 }; });
  success(res, { totalCustomers, totalVendors, verifiedVendors, pendingVendors, totalReviews, visibleReviews, totalCategories, newCustomersThisMonth, totalLeads, monthlySignups, recentVendors });
});

exports.listVendors = asyncHandler(async (req, res) => {
  const { page, limit, skip } = getPagination(req.query, 100);
  const filter = {};
  if (['pending', 'approved', 'rejected'].includes(req.query.status)) filter.verificationStatus = req.query.status;
  if (req.query.search) filter.$or = ['businessName', 'fullName', 'mainCategory', 'city'].map((field) => ({ [field]: { $regex: req.query.search.slice(0, 80), $options: 'i' } }));
  const [vendors, total] = await Promise.all([Vendor.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).select('-aadhaarName -aadhaarEncrypted -aadhaarHash -aadhaarLastFour -aadhaarFrontDocument -aadhaarBackDocument -verificationNotes'), Vendor.countDocuments(filter)]);
  success(res, { vendors, ...paginationMeta(total, page, limit) });
});

exports.listUsers = asyncHandler(async (req, res) => {
  const { page, limit, skip } = getPagination(req.query, 100);
  const filter = {};
  if (req.query.search) filter.$or = ['name', 'phone', 'email'].map((field) => ({ [field]: { $regex: req.query.search.slice(0, 80), $options: 'i' } }));
  const [users, total] = await Promise.all([User.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).select('-refreshTokenHash'), User.countDocuments(filter)]);
  success(res, { users, ...paginationMeta(total, page, limit) });
});

exports.createUser = asyncHandler(async (req, res) => {
  const body = req.body || {};
  if (typeof body.phone !== 'string' || !body.phone.trim()) throw new ApiError(400, 'phone is required', 'VALIDATION_ERROR');
  const role = body.role || 'user';
  if (!['user', 'serviceProvider', 'shopOwner'].includes(role)) throw new ApiError(400, 'role is invalid', 'VALIDATION_ERROR');
  const countryCode = String(body.countryCode || '+91');
  const phone = normalizePhone(body.phone, countryCode);
  if (await User.exists({ phone })) throw new ApiError(409, 'An account with this phone number already exists', 'DUPLICATE_RESOURCE');
  const user = await User.create({ phone, countryCode, name: String(body.name || '').trim(), email: String(body.email || '').trim().toLowerCase(), role });
  success(res, { user: { id: user.id, phone: user.phone, name: user.name, email: user.email, role: user.role } }, 201);
});

exports.createVendor = asyncHandler(async (req, res) => {
  const body = req.body || {};
  const required = ['phone', 'fullName', 'businessName', 'mainCategory', 'businessDescription', 'address', 'area', 'city', 'state', 'pinCode'];
  const missing = required.filter((field) => typeof body[field] !== 'string' || !body[field].trim());
  if (missing.length) throw new ApiError(400, `Required fields are missing: ${missing.join(', ')}`, 'VALIDATION_ERROR');
  const role = body.role || 'serviceProvider';
  if (!['serviceProvider', 'shopOwner'].includes(role)) throw new ApiError(400, 'role must be serviceProvider or shopOwner', 'VALIDATION_ERROR');
  const countryCode = String(body.countryCode || '+91');
  const phone = normalizePhone(body.phone, countryCode);
  const latitude = body.latitude === undefined || body.latitude === '' ? 26.958695 : Number(body.latitude);
  const longitude = body.longitude === undefined || body.longitude === '' ? 75.690729 : Number(body.longitude);
  if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90 || !Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
    throw new ApiError(400, 'latitude or longitude is invalid', 'VALIDATION_ERROR');
  }
  if (await Vendor.exists({ mobileNumber: phone })) throw new ApiError(409, 'A vendor already exists for this phone number', 'DUPLICATE_RESOURCE');

  let user = await User.findOne({ phone });
  let createdUser = false;
  if (!user) {
    user = await User.create({ phone, countryCode, name: body.fullName.trim(), email: String(body.email || '').trim().toLowerCase(), role });
    createdUser = true;
  } else if (user.role && user.role !== role) {
    throw new ApiError(409, `This account already has the ${user.role} role`, 'ROLE_ALREADY_SELECTED');
  } else {
    user.role = role;
    user.name = body.fullName.trim();
    if (body.email) user.email = String(body.email).trim().toLowerCase();
    await user.save();
  }

  const vendorId = new mongoose.Types.ObjectId();
  const savedFiles = [];
  const payload = {
    _id: vendorId, user: user.id, role, fullName: body.fullName.trim(), mobileNumber: phone,
    whatsappNumber: String(body.whatsappNumber || '').trim() || phone,
    email: String(body.email || '').trim().toLowerCase(), businessName: body.businessName.trim(),
    mainCategory: body.mainCategory.trim(), businessDescription: body.businessDescription.trim(),
    address: body.address.trim(), area: body.area.trim(), city: body.city.trim(), district: String(body.district || '').trim(),
    state: body.state.trim(), pinCode: body.pinCode.trim(),
    location: { type: 'Point', coordinates: [longitude, latitude] },
    verificationStatus: 'pending', isProfileVerified: false, isAadhaarVerified: false
  };
  try {
    for (const field of ['profilePhoto', 'businessLogo', 'businessCoverImage']) {
      const file = req.files?.[field]?.[0];
      if (file) {
        payload[field] = await saveFile(file, { category: 'image', access: 'public', vendorId: String(vendorId), kind: field });
        savedFiles.push(payload[field]);
      }
    }
    const vendor = await Vendor.create(payload);
    success(res, { vendor }, 201);
  } catch (error) {
    await Promise.allSettled(savedFiles.map(deleteFile));
    if (createdUser) await User.deleteOne({ _id: user._id });
    throw error;
  }
});

exports.listAdminListings = asyncHandler(async (req, res) => {
  const { page, limit, skip } = getPagination(req.query, 50);
  const filter = { isDeleted: false };
  if (req.query.search) filter.$or = ['name', 'category', 'listingType'].map((field) => ({ [field]: { $regex: req.query.search.slice(0, 80), $options: 'i' } }));
  const [items, total] = await Promise.all([
    Listing.find(filter).populate('vendor', 'businessName fullName').sort({ createdAt: -1 }).skip(skip).limit(limit),
    Listing.countDocuments(filter)
  ]);
  success(res, { listings: items.map((item) => ({ ...serializeListing(item), vendorName: item.vendor?.businessName || 'Unknown vendor' })), ...paginationMeta(total, page, limit) });
});

exports.createAdminListing = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.vendorId)) throw new ApiError(400, 'vendorId is invalid', 'VALIDATION_ERROR');
  const vendor = await Vendor.findById(req.params.vendorId);
  if (!vendor) throw new ApiError(404, 'Vendor not found', 'NOT_FOUND');
  const { listingType, name, category } = req.body || {};
  if (!['product', 'service', 'food'].includes(listingType) || typeof name !== 'string' || !name.trim() || typeof category !== 'string' || !category.trim()) {
    throw new ApiError(400, 'listingType, name, and category are required', 'VALIDATION_ERROR');
  }
  const files = req.files || [];
  if (!files.length) throw new ApiError(400, 'At least one listing image is required', 'VALIDATION_ERROR');
  for (const field of ['price', 'quantity']) {
    if (req.body[field] !== undefined && req.body[field] !== '') {
      const number = Number(req.body[field]);
      if (!Number.isFinite(number) || number < 0) throw new ApiError(400, `${field} must be a non-negative number`, 'VALIDATION_ERROR');
    }
  }
  const stored = [];
  try {
    for (const file of files) stored.push(await saveFile(file, { category: 'image', access: 'public', vendorId: vendor.id, kind: 'listing' }));
    const listing = await Listing.create({
      vendor: vendor.id, listingType, name: name.trim(), category: category.trim(), description: String(req.body.description || '').trim(),
      images: stored, price: req.body.price === undefined || req.body.price === '' ? undefined : Number(req.body.price),
      unit: String(req.body.unit || '').trim(), quantity: req.body.quantity === undefined || req.body.quantity === '' ? undefined : Number(req.body.quantity),
      isActive: Boolean(vendor.isProfileVerified)
    });
    success(res, { listing: serializeListing(listing), vendorName: vendor.businessName }, 201);
  } catch (error) {
    await Promise.allSettled(stored.map(deleteFile));
    throw error;
  }
});

exports.updateAdminListing = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.listingId)) throw new ApiError(400, 'listingId is invalid', 'VALIDATION_ERROR');
  if (typeof req.body.isActive !== 'boolean') throw new ApiError(400, 'isActive must be a boolean', 'VALIDATION_ERROR');
  const listing = await Listing.findOneAndUpdate({ _id: req.params.listingId, isDeleted: false }, { isActive: req.body.isActive }, { new: true });
  if (!listing) throw new ApiError(404, 'Listing not found', 'NOT_FOUND');
  success(res, { id: listing.id, isActive: listing.isActive });
});

exports.deleteAdminListing = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.listingId)) throw new ApiError(400, 'listingId is invalid', 'VALIDATION_ERROR');
  const listing = await Listing.findOneAndUpdate({ _id: req.params.listingId, isDeleted: false }, { isDeleted: true, isActive: false }, { new: true });
  if (!listing) throw new ApiError(404, 'Listing not found', 'NOT_FOUND');
  success(res, { id: listing.id, message: 'Listing removed' });
});

exports.listAdminLeads = asyncHandler(async (req, res) => {
  const { page, limit, skip } = getPagination(req.query, 50);
  const [leads, total] = await Promise.all([
    Lead.find().populate('vendor', 'businessName').populate('customer', 'name phone').sort({ createdAt: -1 }).skip(skip).limit(limit),
    Lead.countDocuments()
  ]);
  success(res, { leads, ...paginationMeta(total, page, limit) });
});

exports.listReviews = asyncHandler(async (req, res) => {
  const { page, limit, skip } = getPagination(req.query, 100);
  const filter = {};
  if (req.query.visible === 'true') filter.isVisible = true;
  if (req.query.visible === 'false') filter.isVisible = false;
  const [reviews, total] = await Promise.all([Review.find(filter).populate('customer', 'name phone').populate('vendor', 'businessName').sort({ createdAt: -1 }).skip(skip).limit(limit), Review.countDocuments(filter)]);
  success(res, { reviews, ...paginationMeta(total, page, limit) });
});

exports.updateReview = asyncHandler(async (req, res) => {
  if (typeof req.body.isVisible !== 'boolean') throw new ApiError(400, 'isVisible must be a boolean', 'VALIDATION_ERROR');
  const review = await Review.findByIdAndUpdate(req.params.reviewId, { isVisible: req.body.isVisible }, { new: true });
  if (!review) throw new ApiError(404, 'Review not found', 'NOT_FOUND');
  success(res, review);
});

exports.listCategories = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.query.search) filter.$or = ['name', 'groupName', 'slug'].map((field) => ({ [field]: { $regex: req.query.search.slice(0, 80), $options: 'i' } }));
  const categories = await Category.find(filter).sort({ groupName: 1, name: 1 });
  success(res, { categories });
});

exports.createCategory = asyncHandler(async (req, res) => {
  const name = String(req.body.name || '').trim();
  const categoryType = req.body.categoryType;
  if (!name || !['service', 'shop'].includes(categoryType)) throw new ApiError(400, 'A name and valid categoryType are required', 'VALIDATION_ERROR');
  const image = req.file ? '' : (req.body.image == null ? '' : String(req.body.image).trim());
  if (image.length > 500 || (image && !/^https?:\/\//i.test(image) && !(image.startsWith('/') && !image.startsWith('//')))) {
    throw new ApiError(400, 'image must be an HTTP(S) URL or a local absolute path', 'VALIDATION_ERROR');
  }
  const slug = name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  let savedImageId;
  try {
    if (req.file) savedImageId = await saveFile(req.file, { category: 'image', access: 'public', kind: 'category' });
    const category = await Category.create({ name, slug, categoryType, groupName: String(req.body.groupName || '').trim(), icon: String(req.body.icon || '').trim(), image: savedImageId ? `/api/v1/media/${savedImageId}` : image || undefined });
    success(res, category, 201);
  } catch (error) {
    if (savedImageId) await deleteFile(savedImageId).catch(() => {});
    throw error;
  }
});

exports.updateCategory = asyncHandler(async (req, res) => {
  const updates = {};
  if (req.body.isActive !== undefined) {
    if (typeof req.body.isActive !== 'boolean') throw new ApiError(400, 'isActive must be a boolean', 'VALIDATION_ERROR');
    updates.isActive = req.body.isActive;
  }
  if (req.body.image !== undefined) {
    const image = req.body.image == null ? '' : String(req.body.image).trim();
    if (image.length > 500 || (image && !/^https?:\/\//i.test(image) && !(image.startsWith('/') && !image.startsWith('//')))) {
      throw new ApiError(400, 'image must be an HTTP(S) URL or a local absolute path', 'VALIDATION_ERROR');
    }
    updates.image = image || undefined;
  }
  if (!Object.keys(updates).length) throw new ApiError(400, 'Provide isActive or image to update', 'VALIDATION_ERROR');
  const category = await Category.findByIdAndUpdate(req.params.categoryId, updates, { new: true, runValidators: true });
  if (!category) throw new ApiError(404, 'Category not found', 'NOT_FOUND');
  success(res, category);
});

exports.verifyVendor = asyncHandler(async (req, res) => {
  const { status, notes } = req.body;
  if (!['approved','rejected'].includes(status)) throw new ApiError(400, 'status must be approved or rejected', 'VALIDATION_ERROR');
  const vendor = await Vendor.findById(req.params.vendorId);
  if (!vendor) throw new ApiError(404, 'Vendor not found', 'NOT_FOUND');
  vendor.verificationStatus = status;
  vendor.isProfileVerified = status === 'approved';
  vendor.isAadhaarVerified = status === 'approved';
  vendor.verificationNotes = notes;
  await vendor.save();
  success(res, { vendorId: vendor.id, verificationStatus: vendor.verificationStatus, isProfileVerified: vendor.isProfileVerified });
});

exports.getVendorDocuments = asyncHandler(async (req, res) => {
  const documentType = req.params.documentType;
  if (!['front', 'back'].includes(documentType)) throw new ApiError(400, 'documentType must be front or back', 'VALIDATION_ERROR');
  const vendor = await Vendor.findById(req.params.vendorId).select('+aadhaarFrontDocument +aadhaarBackDocument +aadhaarLastFour');
  if (!vendor) throw new ApiError(404, 'Vendor not found', 'NOT_FOUND');
  const fileId = documentType === 'front' ? vendor.aadhaarFrontDocument : vendor.aadhaarBackDocument;
  const sent = await sendFile(fileId, res, { access: 'private', category: 'identity-document', vendorId: vendor.id });
  if (!sent) throw new ApiError(404, 'Document not found', 'NOT_FOUND');
});
