const Category = require('../models/Category');
const Vendor = require('../models/Vendor');
const ApiError = require('../utils/apiError');
const asyncHandler = require('../utils/asyncHandler');
const { success } = require('../utils/apiResponse');
const { getPagination, paginationMeta } = require('../utils/pagination');
const { serializeVendor } = require('../services/vendorSerializer');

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
  const category = await Category.findOne({ $or: [{ _id: req.params.categoryId }, { slug: req.params.categoryId }], isActive: true });
  if (!category) throw new ApiError(404, 'Category not found', 'NOT_FOUND');
  const { page, limit, skip } = getPagination(req.query);
  const filter = { mainCategory: category.name, isActive: true, isProfileVerified: true };
  const [vendors, total] = await Promise.all([Vendor.find(filter).sort({ averageRating: -1 }).skip(skip).limit(limit), Vendor.countDocuments(filter)]);
  success(res, { businesses: vendors.map((vendor) => serializeVendor(vendor)), ...paginationMeta(total, page, limit) });
});
