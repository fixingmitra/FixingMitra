const JobPostType = require('../models/JobPostType');
const ApiError = require('../utils/apiError');
const asyncHandler = require('../utils/asyncHandler');
const { success } = require('../utils/apiResponse');
const mongoose = require('mongoose');

const slugify = (name) => name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

exports.list = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.query.active !== 'all') filter.isActive = true;
  if (req.query.search) filter.$or = ['name', 'slug'].map((field) => ({ [field]: { $regex: String(req.query.search).slice(0, 80), $options: 'i' } }));
  const postTypes = await JobPostType.find(filter).sort({ name: 1 });
  success(res, { postTypes });
});

exports.create = asyncHandler(async (req, res) => {
  const name = String(req.body.name || '').trim();
  if (!name) throw new ApiError(400, 'A post type name is required', 'VALIDATION_ERROR');
  const slug = slugify(name);
  if (!slug) throw new ApiError(400, 'Post type name must contain letters or numbers', 'VALIDATION_ERROR');
  const postType = await JobPostType.create({ name, slug, description: String(req.body.description || '').trim() || undefined });
  success(res, postType, 201);
});

exports.update = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.postTypeId)) throw new ApiError(400, 'postTypeId is invalid', 'VALIDATION_ERROR');
  const postType = await JobPostType.findById(req.params.postTypeId);
  if (!postType) throw new ApiError(404, 'Job post type not found', 'NOT_FOUND');
  if (req.body.name !== undefined) {
    const name = String(req.body.name).trim();
    const slug = slugify(name);
    if (!name || !slug) throw new ApiError(400, 'A valid post type name is required', 'VALIDATION_ERROR');
    postType.name = name;
    postType.slug = slug;
  }
  if (req.body.description !== undefined) postType.description = String(req.body.description).trim();
  if (req.body.isActive !== undefined) {
    if (typeof req.body.isActive !== 'boolean') throw new ApiError(400, 'isActive must be a boolean', 'VALIDATION_ERROR');
    postType.isActive = req.body.isActive;
  }
  await postType.save();
  success(res, postType);
});

exports.remove = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.postTypeId)) throw new ApiError(400, 'postTypeId is invalid', 'VALIDATION_ERROR');
  const postType = await JobPostType.findByIdAndUpdate(req.params.postTypeId, { isActive: false }, { new: true });
  if (!postType) throw new ApiError(404, 'Job post type not found', 'NOT_FOUND');
  success(res, postType);
});
