const Favorite = require('../models/Favorite');
const Vendor = require('../models/Vendor');
const ApiError = require('../utils/apiError');
const asyncHandler = require('../utils/asyncHandler');
const { success } = require('../utils/apiResponse');
const { getPagination, paginationMeta } = require('../utils/pagination');
const { serializeVendor } = require('../services/vendorSerializer');

exports.getProfile = asyncHandler(async (req, res) => success(res, { id: req.user.id, phone: req.user.phone, name: req.user.name, email: req.user.email, role: req.user.role, createdAt: req.user.createdAt }));

exports.updateProfile = asyncHandler(async (req, res) => {
  if (req.body.name !== undefined) req.user.name = String(req.body.name).trim();
  if (req.body.email !== undefined) req.user.email = String(req.body.email).trim().toLowerCase();
  await req.user.save();
  success(res, { id: req.user.id, phone: req.user.phone, name: req.user.name, email: req.user.email, role: req.user.role });
});

exports.getFavorites = asyncHandler(async (req, res) => {
  const { page, limit, skip } = getPagination(req.query);
  const [favorites, total] = await Promise.all([
    Favorite.find({ customer: req.user.id }).populate('vendor').sort({ createdAt: -1 }).skip(skip).limit(limit),
    Favorite.countDocuments({ customer: req.user.id })
  ]);
  success(res, { favorites: favorites.map((item) => serializeVendor(item.vendor)), ...paginationMeta(total, page, limit) });
});

exports.addFavorite = asyncHandler(async (req, res) => {
  const vendor = await Vendor.findById(req.body.vendorId);
  if (!vendor || !vendor.isActive || !vendor.isProfileVerified) throw new ApiError(404, 'Business not found', 'NOT_FOUND');
  await Favorite.updateOne({ customer: req.user.id, vendor: vendor.id }, { $setOnInsert: { customer: req.user.id, vendor: vendor.id } }, { upsert: true });
  success(res, { vendorId: vendor.id }, 201);
});

exports.removeFavorite = asyncHandler(async (req, res) => {
  await Favorite.deleteOne({ customer: req.user.id, vendor: req.params.vendorId });
  res.status(204).end();
});
