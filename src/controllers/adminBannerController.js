const mongoose = require('mongoose');
const Banner = require('../models/Banner');
const ApiError = require('../utils/apiError');
const asyncHandler = require('../utils/asyncHandler');
const { success } = require('../utils/apiResponse');
const { saveFile, deleteFile } = require('../services/fileStorage');

function uploadedImagePath(fileId) { return `/api/v1/media/${fileId}`; }
function uploadedImageId(image) {
  const match = String(image || '').match(/^\/api\/v1\/media\/([a-f\d]{24})$/i);
  return match?.[1] || null;
}

function normalizedInput(body, current = {}) {
  const image = body.image === undefined ? current.image : String(body.image).trim();
  const title = body.title === undefined ? current.title : String(body.title).trim();
  const description = body.description === undefined ? current.description || '' : String(body.description).trim();
  let navigationType = body.navigationType || current.navigationType;
  let navigationTarget = body.navigationTarget === undefined ? current.navigationTarget : String(body.navigationTarget).trim();

  if (body.link !== undefined) { navigationType = 'link'; navigationTarget = String(body.link).trim(); }
  if (body.page !== undefined) { navigationType = 'page'; navigationTarget = String(body.page).trim(); }
  if (!image || image.length > 500 || !isSafeImageRef(image)) throw new ApiError(400, 'image must be an HTTP(S) URL or a local absolute path', 'VALIDATION_ERROR');
  if (!title || title.length > 120) throw new ApiError(400, 'title is required and must be at most 120 characters', 'VALIDATION_ERROR');
  if (description.length > 500) throw new ApiError(400, 'description must be at most 500 characters', 'VALIDATION_ERROR');
  if (!['link', 'page'].includes(navigationType) || !navigationTarget || navigationTarget.length > 500) throw new ApiError(400, 'Provide a valid navigationType and navigationTarget', 'VALIDATION_ERROR');
  if (navigationType === 'link' && !isSafeLink(navigationTarget)) throw new ApiError(400, 'link must be an HTTP(S) URL or a local absolute path', 'VALIDATION_ERROR');
  if (navigationType === 'page' && !/^[a-z0-9_-]+$/i.test(navigationTarget)) throw new ApiError(400, 'page must be a valid page key', 'VALIDATION_ERROR');

  const result = { image, title, description, navigationType, navigationTarget };
  if (body.isActive !== undefined || current.isActive !== undefined) {
    const isActive = body.isActive === undefined ? current.isActive : body.isActive;
    if (typeof isActive !== 'boolean') throw new ApiError(400, 'isActive must be a boolean', 'VALIDATION_ERROR');
    result.isActive = isActive;
  }
  if (body.sortOrder !== undefined || current.sortOrder !== undefined) {
    const sortOrder = body.sortOrder === undefined ? current.sortOrder : Number(body.sortOrder);
    if (!Number.isInteger(sortOrder) || sortOrder < 0) throw new ApiError(400, 'sortOrder must be a non-negative integer', 'VALIDATION_ERROR');
    result.sortOrder = sortOrder;
  }
  return result;
}

function isSafeImageRef(value) { return isSafeLink(value); }
function isSafeLink(value) { return /^https?:\/\//i.test(value) || (value.startsWith('/') && !value.startsWith('//')); }

exports.list = asyncHandler(async (req, res) => {
  const banners = await Banner.find().sort({ sortOrder: 1, createdAt: -1 });
  success(res, { banners, total: banners.length });
});

exports.create = asyncHandler(async (req, res) => {
  let imageId;
  try {
    if (req.file) imageId = await saveFile(req.file, { category: 'image', access: 'public', kind: 'banner' });
    const body = { ...(req.body || {}), ...(imageId ? { image: uploadedImagePath(imageId) } : {}) };
    const banner = await Banner.create(normalizedInput(body));
    success(res, { banner }, 201);
  } catch (error) {
    if (imageId) await deleteFile(imageId).catch(() => {});
    throw error;
  }
});

exports.update = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.bannerId)) throw new ApiError(400, 'bannerId is invalid', 'VALIDATION_ERROR');
  const banner = await Banner.findById(req.params.bannerId);
  if (!banner) throw new ApiError(404, 'Banner not found', 'NOT_FOUND');
  const priorImageId = uploadedImageId(banner.image);
  let imageId;
  try {
    if (req.file) imageId = await saveFile(req.file, { category: 'image', access: 'public', kind: 'banner' });
    const body = { ...(req.body || {}), ...(imageId ? { image: uploadedImagePath(imageId) } : {}) };
    Object.assign(banner, normalizedInput(body, banner.toObject()));
    await banner.save();
  } catch (error) {
    if (imageId) await deleteFile(imageId).catch(() => {});
    throw error;
  }
  if (imageId) {
    if (priorImageId && priorImageId !== imageId) await deleteFile(priorImageId).catch(() => {});
  }
  success(res, { banner });
});

exports.remove = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.bannerId)) throw new ApiError(400, 'bannerId is invalid', 'VALIDATION_ERROR');
  const banner = await Banner.findByIdAndDelete(req.params.bannerId);
  if (!banner) throw new ApiError(404, 'Banner not found', 'NOT_FOUND');
  const imageId = uploadedImageId(banner.image);
  if (imageId) await deleteFile(imageId).catch(() => {});
  success(res, { bannerId: banner.id, message: 'Banner deleted successfully' });
});
