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
  const slug = name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const category = await Category.create({ name, slug, categoryType, groupName: String(req.body.groupName || '').trim(), icon: String(req.body.icon || '').trim() });
  success(res, category, 201);
});

exports.updateCategory = asyncHandler(async (req, res) => {
  if (typeof req.body.isActive !== 'boolean') throw new ApiError(400, 'isActive must be a boolean', 'VALIDATION_ERROR');
  const category = await Category.findByIdAndUpdate(req.params.categoryId, { isActive: req.body.isActive }, { new: true });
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
