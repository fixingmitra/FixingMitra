const Review = require('../models/Review');
const Vendor = require('../models/Vendor');
const ApiError = require('../utils/apiError');
const asyncHandler = require('../utils/asyncHandler');
const { success } = require('../utils/apiResponse');
const { getPagination, paginationMeta } = require('../utils/pagination');

exports.list = asyncHandler(async (req, res) => {
  if (!req.query.vendorId) throw new ApiError(400, 'vendorId is required', 'VALIDATION_ERROR');
  const { page, limit, skip } = getPagination(req.query);
  const filter = { vendor: req.query.vendorId, isVisible: true };
  if (req.query.listingId) filter.listing = req.query.listingId;
  if (req.query.rating) filter.rating = Number(req.query.rating);
  const [reviews, total, summary] = await Promise.all([Review.find(filter).populate('customer', 'name').sort({ createdAt: -1 }).skip(skip).limit(limit), Review.countDocuments(filter), Review.aggregate([{ $match: { vendor: require('mongoose').Types.ObjectId.createFromHexString(req.query.vendorId), isVisible: true } }, { $group: { _id: null, averageRating: { $avg: '$rating' } } }])]);
  success(res, { reviews, ...paginationMeta(total, page, limit), averageRating: summary[0]?.averageRating || 0 });
});

exports.create = asyncHandler(async (req, res) => {
  const { vendorId, listingId, rating, comment } = req.body;
  const score = Number(rating);
  if (!vendorId || !Number.isFinite(score) || score < 0.5 || score > 5 || score * 2 % 1 !== 0) throw new ApiError(400, 'A vendorId and rating from 0.5 to 5 in 0.5 increments are required', 'VALIDATION_ERROR');
  const vendor = await Vendor.findOne({ _id: vendorId, isActive: true, isProfileVerified: true });
  if (!vendor) throw new ApiError(404, 'Business not found', 'NOT_FOUND');
  const review = await Review.create({ vendor: vendor.id, listing: listingId || null, customer: req.user.id, rating: score, comment });
  const stats = await Review.aggregate([{ $match: { vendor: vendor._id, isVisible: true } }, { $group: { _id: null, averageRating: { $avg: '$rating' }, totalReviews: { $sum: 1 } } }]);
  vendor.averageRating = stats[0].averageRating;
  vendor.totalReviews = stats[0].totalReviews;
  await vendor.save();
  success(res, review, 201);
});
