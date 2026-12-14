const Job = require('../models/Job');
const JobPostType = require('../models/JobPostType');
const Vendor = require('../models/Vendor');
const ApiError = require('../utils/apiError');
const asyncHandler = require('../utils/asyncHandler');
const { success } = require('../utils/apiResponse');
const { getPagination, paginationMeta } = require('../utils/pagination');
const { saveFile, deleteFile, publicUrl } = require('../services/fileStorage');
const mongoose = require('mongoose');

function serializeJob(job) {
  const value = job?.toObject ? job.toObject() : { ...job };
  value.image = value.image ? publicUrl(value.image) : null;
  value.validTill = value.validTill || value.validUntil;
  value.salaryRange = value.salaryMin == null && value.salaryMax == null
    ? null
    : `${value.salaryCurrency || 'INR'} ${value.salaryMin == null ? '—' : value.salaryMin} – ${value.salaryMax == null ? '—' : value.salaryMax}`;
  return value;
}

function readBoolean(value, fallback) {
  if (value === undefined) return fallback;
  if (typeof value === 'boolean') return value;
  if (value === 'true' || value === '1') return true;
  if (value === 'false' || value === '0') return false;
  throw new ApiError(400, 'isActive must be a boolean', 'VALIDATION_ERROR');
}

function readSalary(body, current = {}) {
  const minValue = body.salaryMin === undefined ? current.salaryMin : body.salaryMin;
  const maxValue = body.salaryMax === undefined ? current.salaryMax : body.salaryMax;
  const salaryMin = minValue === '' || minValue == null ? undefined : Number(minValue);
  const salaryMax = maxValue === '' || maxValue == null ? undefined : Number(maxValue);
  if (salaryMin !== undefined && (!Number.isFinite(salaryMin) || salaryMin < 0)) throw new ApiError(400, 'salaryMin must be a non-negative number', 'VALIDATION_ERROR');
  if (salaryMax !== undefined && (!Number.isFinite(salaryMax) || salaryMax < 0)) throw new ApiError(400, 'salaryMax must be a non-negative number', 'VALIDATION_ERROR');
  if (salaryMin !== undefined && salaryMax !== undefined && salaryMin > salaryMax) throw new ApiError(400, 'salaryMin cannot exceed salaryMax', 'VALIDATION_ERROR');
  return { salaryMin, salaryMax };
}

async function getVendor(userId) {
  const vendor = await Vendor.findOne({ user: userId });
  if (!vendor) throw new ApiError(404, 'Vendor profile not found', 'NOT_FOUND');
  return vendor;
}

function validateJobId(jobId) {
  if (!mongoose.isValidObjectId(jobId)) throw new ApiError(400, 'jobId is invalid', 'VALIDATION_ERROR');
}

function readJobContact(value) {
  return typeof value === 'string' ? value : '';
}

exports.listPostTypes = asyncHandler(async (_req, res) => {
  const postTypes = await JobPostType.find({ isActive: true }).sort({ name: 1 });
  success(res, { postTypes });
});

exports.listJobs = asyncHandler(async (req, res) => {
  const vendor = await getVendor(req.user.id);
  const { page, limit, skip } = getPagination(req.query);
  const filter = { vendor: vendor.id, isDeleted: false };
  if (req.query.isActive !== undefined) filter.isActive = readBoolean(req.query.isActive);
  if (req.query.postType) {
    if (!mongoose.isValidObjectId(req.query.postType)) throw new ApiError(400, 'postType is invalid', 'VALIDATION_ERROR');
    filter.postType = req.query.postType;
  }
  const [jobs, total] = await Promise.all([
    Job.find(filter).populate('postType', 'name slug').sort({ createdAt: -1 }).skip(skip).limit(limit),
    Job.countDocuments(filter)
  ]);
  success(res, { jobs: jobs.map(serializeJob), ...paginationMeta(total, page, limit) });
});

exports.createJob = asyncHandler(async (req, res) => {
  const vendor = await getVendor(req.user.id);
  if (!vendor.isActive || !vendor.isProfileVerified) throw new ApiError(403, 'Vendor account must be active and verified before publishing jobs', 'FORBIDDEN');
  const postName = String(req.body.postName || '').trim();
  const description = String(req.body.description || '').trim();
  const validityInput = req.body.validTill || req.body.validUntil;
  if (!postName || !description || !req.body.postType || !validityInput) {
    throw new ApiError(400, 'postName, description, postType, and validTill are required', 'VALIDATION_ERROR');
  }
  if (!mongoose.isValidObjectId(req.body.postType)) throw new ApiError(400, 'postType is invalid', 'VALIDATION_ERROR');
  const postType = await JobPostType.findOne({ _id: req.body.postType, isActive: true });
  if (!postType) throw new ApiError(400, 'Choose an active job post type', 'VALIDATION_ERROR');
  const validUntil = new Date(validityInput);
  if (!Number.isFinite(validUntil.getTime()) || validUntil <= new Date()) throw new ApiError(400, 'validTill must be a future date', 'VALIDATION_ERROR');
  if (!req.file) throw new ApiError(400, 'A job image is required', 'VALIDATION_ERROR');
  const { salaryMin, salaryMax } = readSalary(req.body);
  let image;
  try {
    if (req.file) image = await saveFile(req.file, { category: 'image', access: 'public', vendorId: String(vendor.id), kind: 'job' });
    const job = await Job.create({
      vendor: vendor.id, postName, description, vendorBusinessName: vendor.businessName,
      salaryMin, salaryMax, salaryCurrency: String(req.body.salaryCurrency || 'INR').trim().toUpperCase(), postType: postType.id,
      vendorMobileNumber: readJobContact(req.body.vendorMobileNumber),
      whatsappNumber: readJobContact(req.body.whatsappNumber),
      email: readJobContact(req.body.email), image: image || null, validTill: validUntil, validUntil,
      isActive: readBoolean(req.body.isActive, true), isFavorite: readBoolean(req.body.isFavorite, false)
    });
    await job.populate('postType', 'name slug');
    success(res, { jobId: job.id, job: serializeJob(job) }, 201);
  } catch (error) {
    if (image) await deleteFile(image).catch(() => {});
    throw error;
  }
});

exports.updateJob = asyncHandler(async (req, res) => {
  validateJobId(req.params.jobId);
  const vendor = await getVendor(req.user.id);
  const job = await Job.findOne({ _id: req.params.jobId, vendor: vendor.id, isDeleted: false });
  if (!job) throw new ApiError(404, 'Job not found', 'NOT_FOUND');
  for (const field of ['postName', 'description']) {
    if (req.body[field] !== undefined) {
      const value = String(req.body[field]).trim();
      if (!value) throw new ApiError(400, `${field} cannot be empty`, 'VALIDATION_ERROR');
      job[field] = value;
    }
  }
  for (const field of ['vendorMobileNumber', 'whatsappNumber', 'email']) {
    if (req.body[field] !== undefined) job[field] = readJobContact(req.body[field]);
  }
  if (req.body.postType !== undefined) {
    if (!mongoose.isValidObjectId(req.body.postType)) throw new ApiError(400, 'postType is invalid', 'VALIDATION_ERROR');
    const postType = await JobPostType.findOne({ _id: req.body.postType, isActive: true });
    if (!postType) throw new ApiError(400, 'Choose an active job post type', 'VALIDATION_ERROR');
    job.postType = postType.id;
  }
  const validityInput = req.body.validTill ?? req.body.validUntil;
  if (validityInput !== undefined) {
    const validUntil = new Date(validityInput);
    if (!Number.isFinite(validUntil.getTime()) || validUntil <= new Date()) throw new ApiError(400, 'validTill must be a future date', 'VALIDATION_ERROR');
    job.validTill = validUntil;
    job.validUntil = validUntil;
  }
  if (req.body.salaryMin !== undefined || req.body.salaryMax !== undefined) Object.assign(job, readSalary(req.body, job));
  if (req.body.salaryCurrency !== undefined) job.salaryCurrency = String(req.body.salaryCurrency).trim().toUpperCase();
  if (req.body.isActive !== undefined) job.isActive = readBoolean(req.body.isActive);
  if (req.body.isFavorite !== undefined) job.isFavorite = readBoolean(req.body.isFavorite);
  const oldImage = job.image;
  let newImage;
  try {
    if (req.file) {
      newImage = await saveFile(req.file, { category: 'image', access: 'public', vendorId: String(vendor.id), kind: 'job' });
      job.image = newImage;
    }
    await job.save();
  } catch (error) {
    if (newImage) await deleteFile(newImage).catch(() => {});
    throw error;
  }
  if (newImage && oldImage) await deleteFile(oldImage).catch(() => {});
  await job.populate('postType', 'name slug');
  success(res, serializeJob(job));
});

exports.deleteJob = asyncHandler(async (req, res) => {
  validateJobId(req.params.jobId);
  const vendor = await getVendor(req.user.id);
  const job = await Job.findOneAndUpdate({ _id: req.params.jobId, vendor: vendor.id, isDeleted: false }, { isDeleted: true, isActive: false }, { new: true });
  if (!job) throw new ApiError(404, 'Job not found', 'NOT_FOUND');
  res.status(204).end();
});
