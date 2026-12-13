const mongoose = require('mongoose');
const Job = require('../models/Job');
const JobPostType = require('../models/JobPostType');
const Vendor = require('../models/Vendor');
const ApiError = require('../utils/apiError');
const asyncHandler = require('../utils/asyncHandler');
const { success } = require('../utils/apiResponse');
const { getPagination, paginationMeta } = require('../utils/pagination');
const { getUserLocation, findNearbyVendors } = require('../services/nearbyBusinesses');
const { publicUrl } = require('../services/fileStorage');

const EARTH_RADIUS_KM = 6371.0088;

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function distanceKm(latitudeA, longitudeA, latitudeB, longitudeB) {
  const radians = (degrees) => degrees * Math.PI / 180;
  const dLatitude = radians(latitudeB - latitudeA);
  const dLongitude = radians(longitudeB - longitudeA);
  const a = Math.sin(dLatitude / 2) ** 2
    + Math.cos(radians(latitudeA)) * Math.cos(radians(latitudeB)) * Math.sin(dLongitude / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function serializeJob(job, distance) {
  const value = job?.toObject ? job.toObject() : { ...job };
  value.image = value.image ? publicUrl(value.image) : null;
  value.validTill = value.validTill || value.validUntil;
  value.salaryRange = value.salaryMin == null && value.salaryMax == null
    ? null
    : `${value.salaryCurrency || 'INR'} ${value.salaryMin == null ? '—' : value.salaryMin} – ${value.salaryMax == null ? '—' : value.salaryMax}`;
  if (distance !== undefined) value.distanceKm = Math.round(distance * 10) / 10;
  return value;
}

function currentPublicJobFilter(now = new Date()) {
  return { isActive: true, isDeleted: false, $or: [{ validTill: { $gt: now } }, { validTill: { $exists: false }, validUntil: { $gt: now } }] };
}

async function resolvePostType(value) {
  if (!value) return null;
  if (mongoose.isValidObjectId(value)) return value;
  const escaped = escapeRegex(value);
  const postType = await JobPostType.findOne({ $or: [{ slug: String(value).toLowerCase() }, { name: new RegExp(`^${escaped}$`, 'i') }] }).select('_id');
  if (!postType) throw new ApiError(404, 'Job post type not found', 'NOT_FOUND');
  return postType._id;
}

exports.listPostTypes = asyncHandler(async (_req, res) => {
  const postTypes = await JobPostType.find({ isActive: true }).sort({ name: 1 });
  success(res, { postTypes });
});

exports.nearby = asyncHandler(async (req, res) => {
  const address = await getUserLocation(req.user.id);
  const { latitude, longitude } = address;
  const { page, limit, skip } = getPagination(req.query);
  const vendors = await findNearbyVendors({ address });

  if (!vendors.length) return success(res, { jobs: [], ...paginationMeta(0, page, limit) });
  const vendorLocations = new Map(vendors.map((vendor) => [String(vendor._id), vendor.location?.coordinates || []]));
  const filter = { ...currentPublicJobFilter(), vendor: { $in: vendors.map((vendor) => vendor._id) } };
  const [jobs, total] = await Promise.all([
    Job.find(filter).populate('postType', 'name slug').sort({ createdAt: -1 }).skip(skip).limit(limit),
    Job.countDocuments(filter)
  ]);
  const results = jobs.map((job) => {
    const [vendorLongitude, vendorLatitude] = vendorLocations.get(String(job.vendor)) || [];
    const distance = Number.isFinite(vendorLatitude) && Number.isFinite(vendorLongitude)
      ? distanceKm(latitude, longitude, vendorLatitude, vendorLongitude)
      : null;
    return serializeJob(job, distance);
  });
  success(res, { jobs: results, ...paginationMeta(total, page, limit) });
});

exports.search = asyncHandler(async (req, res) => {
  const title = String(req.query.title || req.query.q || '').trim();
  const typeFilter = req.query.postType ? await resolvePostType(String(req.query.postType).trim()) : null;
  if (!title && !typeFilter) throw new ApiError(400, 'Provide a title or postType to search jobs', 'VALIDATION_ERROR');

  const filter = currentPublicJobFilter();
  if (title) filter.postName = new RegExp(escapeRegex(title.slice(0, 100)), 'i');
  if (typeFilter) filter.postType = typeFilter;
  const { page, limit, skip } = getPagination(req.query);
  const [jobs, total] = await Promise.all([
    Job.find(filter).populate('postType', 'name slug').sort({ createdAt: -1 }).skip(skip).limit(limit),
    Job.countDocuments(filter)
  ]);
  success(res, { jobs: jobs.map((job) => serializeJob(job)), ...paginationMeta(total, page, limit) });
});

exports.details = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.jobId)) throw new ApiError(400, 'jobId is invalid', 'VALIDATION_ERROR');
  const job = await Job.findOne({ _id: req.params.jobId, ...currentPublicJobFilter() }).populate('postType', 'name slug');
  if (!job) throw new ApiError(404, 'Job not found', 'NOT_FOUND');
  const vendor = await Vendor.findOne({ _id: job.vendor, isActive: true, isProfileVerified: true }).select('businessName mainCategory city area state location');
  if (!vendor) throw new ApiError(404, 'Job not found', 'NOT_FOUND');
  const result = serializeJob(job);
  result.vendor = vendor;
  success(res, result);
});
