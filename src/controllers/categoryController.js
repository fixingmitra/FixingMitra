const Category = require('../models/Category');
const ApiError = require('../utils/apiError');
const asyncHandler = require('../utils/asyncHandler');
const { success } = require('../utils/apiResponse');
const mongoose = require('mongoose');
const { getUserLocation, findNearbyBusinessCards } = require('../services/nearbyBusinesses');

exports.list = asyncHandler(async (req, res) => {
  const filter = { isActive: true };
  if (req.query.type) filter.categoryType = req.query.type;
  if (req.query.groupName) filter.groupName = req.query.groupName;
  const categories = await Category.find(filter).sort({ groupName: 1, name: 1 });
  const grouped = categories.reduce((groups, category) => {
    groups[category.groupName || 'Other'] ||= [];
    groups[category.groupName || 'Other'].push(category.name);
    return groups;
  }, {});
  success(res, { categories, grouped });
});

exports.get = asyncHandler(async (req, res) => {
  const category = await Category.findOne({ $or: [{ _id: req.params.categoryId }, { slug: req.params.categoryId }], isActive: true });
  if (!category) throw new ApiError(404, 'Category not found', 'NOT_FOUND');
  success(res, category);
});

exports.businesses = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.categoryId)) throw new ApiError(400, 'categoryId is invalid', 'VALIDATION_ERROR');
  const category = await Category.findOne({ _id: req.params.categoryId, isActive: true });
  if (!category) throw new ApiError(404, 'Category not found', 'NOT_FOUND');
  const address = await getUserLocation(req.user.id);
  const businesses = await findNearbyBusinessCards({ userId: req.user.id, address, category: category.name });
  success(res, { category: { id: String(category._id), image: category.image || null, title: category.name }, businesses, total: businesses.length });
});
