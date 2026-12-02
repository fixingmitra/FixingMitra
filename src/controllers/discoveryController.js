const mongoose = require('mongoose');
const Vendor = require('../models/Vendor');
const Listing = require('../models/Listing');
const Lead = require('../models/Lead');
const ContactEvent = require('../models/ContactEvent');
const Review = require('../models/Review');
const ApiError = require('../utils/apiError');
const asyncHandler = require('../utils/asyncHandler');
const { success } = require('../utils/apiResponse');
const { getPagination, paginationMeta } = require('../utils/pagination');
const { serializeVendor } = require('../services/vendorSerializer');
const { serializeListing } = require('../services/fileStorage');

function locationFilter(query) {
  if (query.latitude === undefined && query.longitude === undefined) return {};
  const latitude = Number(query.latitude); const longitude = Number(query.longitude);
  const radius = Math.min(50, Number(query.radius) || 10);
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude) || latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) throw new ApiError(400, 'Valid latitude and longitude are required together', 'VALIDATION_ERROR');
  return { location: { $geoWithin: { $centerSphere: [[longitude, latitude], radius / 6378.1] } } };
}

exports.listBusinesses = asyncHandler(async (req, res) => {
  const { page, limit, skip } = getPagination(req.query);
  const filter = { isActive: true, isProfileVerified: true, ...locationFilter(req.query) };
  if (req.query.category) filter.mainCategory = new RegExp(`^${escapeRegex(req.query.category)}$`, 'i');
  const sortFields = { rating: { averageRating: -1 }, reviewCount: { totalReviews: -1 }, createdAt: { createdAt: -1 }, distance: { createdAt: -1 } };
  const [vendors, total] = await Promise.all([Vendor.find(filter).sort(sortFields[req.query.sortBy] || { createdAt: -1 }).skip(skip).limit(limit), Vendor.countDocuments(filter)]);
  success(res, { businesses: vendors.map((vendor) => serializeVendor(vendor)), ...paginationMeta(total, page, limit) });
});

function escapeRegex(value) { return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }

exports.nearbyBusinesses = asyncHandler(async (req, res) => {
  const latitude = Number(req.query.latitude); const longitude = Number(req.query.longitude);
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) throw new ApiError(400, 'latitude and longitude are required', 'VALIDATION_ERROR');
  const radius = Math.min(50, Number(req.query.radius) || 10);
  const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));
  const filter = { isActive: true, isProfileVerified: true };
  if (req.query.category) filter.mainCategory = new RegExp(`^${escapeRegex(req.query.category)}$`, 'i');
  const vendors = await Vendor.find({ ...filter, location: { $geoWithin: { $centerSphere: [[longitude, latitude], radius / 6378.1] } } }).limit(limit);
  const withDistance = vendors.map((vendor) => {
    const [lon, lat] = vendor.location.coordinates;
    const radians = Math.PI / 180;
    const dLat = (lat - latitude) * radians; const dLon = (lon - longitude) * radians;
    const a = Math.sin(dLat / 2) ** 2 + Math.cos(latitude * radians) * Math.cos(lat * radians) * Math.sin(dLon / 2) ** 2;
    return { ...serializeVendor(vendor), distance: Math.round(6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)) * 10) / 10 };
  }).sort((a, b) => a.distance - b.distance);
  success(res, { businesses: withDistance, total: withDistance.length, page: 1, limit, hasMore: false });
});

exports.searchBusinesses = asyncHandler(async (req, res) => {
  if (!req.query.q?.trim()) throw new ApiError(400, 'Search query q is required', 'VALIDATION_ERROR');
  const { page, limit, skip } = getPagination(req.query);
  const term = escapeRegex(req.query.q.trim());
  const filter = { isActive: true, isProfileVerified: true, $or: [
    { businessName: new RegExp(term, 'i') }, { fullName: new RegExp(term, 'i') },
    { mainCategory: new RegExp(term, 'i') }, { subCategories: new RegExp(term, 'i') }, { businessDescription: new RegExp(term, 'i') }
  ] };
  if (req.query.category) filter.mainCategory = new RegExp(`^${escapeRegex(req.query.category)}$`, 'i');
  const geo = locationFilter(req.query);
  Object.assign(filter, geo);
  const [vendors, total] = await Promise.all([Vendor.find(filter).sort({ averageRating: -1 }).skip(skip).limit(limit), Vendor.countDocuments(filter)]);
  success(res, { results: vendors.map((vendor) => serializeVendor(vendor)), ...paginationMeta(total, page, limit) });
});

exports.getBusiness = asyncHandler(async (req, res) => {
  const vendor = await Vendor.findOne({ _id: req.params.vendorId, isActive: true, isProfileVerified: true });
  if (!vendor) throw new ApiError(404, 'Business not found', 'NOT_FOUND');
  const [listings, reviews] = await Promise.all([
    Listing.find({ vendor: vendor.id, isActive: true, isDeleted: false }).sort({ createdAt: -1 }).limit(50),
    Review.find({ vendor: vendor.id, isVisible: true }).populate('customer', 'name').sort({ createdAt: -1 }).limit(20)
  ]);
  success(res, { vendor: serializeVendor(vendor), listings: listings.map(serializeListing), reviews, stats: { totalReviews: vendor.totalReviews, averageRating: vendor.averageRating, profileViews: vendor.profileViews } });
});

exports.trackView = asyncHandler(async (req, res) => {
  const vendor = await Vendor.findOneAndUpdate({ _id: req.params.vendorId, isActive: true, isProfileVerified: true }, { $inc: { profileViews: 1 } }, { new: true });
  if (!vendor) throw new ApiError(404, 'Business not found', 'NOT_FOUND');
  await ContactEvent.create({ vendor: vendor.id, customer: req.user?.id || null, contactType: 'profileView', sourceScreen: req.body.sourceScreen || 'business_detail', ipAddress: req.ip });
  success(res, { message: 'Business view recorded' }, 201);
});

exports.createContactEvent = asyncHandler(async (req, res) => {
  const { vendorId, listingId, contactType, sourceScreen, message } = req.body;
  if (!mongoose.isValidObjectId(vendorId)) throw new ApiError(400, 'vendorId is invalid', 'VALIDATION_ERROR');
  if (!['call','whatsapp','profileView','productView'].includes(contactType)) throw new ApiError(400, 'contactType is invalid', 'VALIDATION_ERROR');
  const vendor = await Vendor.findOne({ _id: vendorId, isActive: true, isProfileVerified: true });
  if (!vendor) throw new ApiError(404, 'Business not found', 'NOT_FOUND');
  let listing = null;
  if (listingId) {
    listing = await Listing.findOne({ _id: listingId, vendor: vendor.id, isActive: true, isDeleted: false });
    if (!listing) throw new ApiError(404, 'Listing not found', 'NOT_FOUND');
  }
  const event = await ContactEvent.create({ vendor: vendor.id, customer: req.user?.id || null, listing: listing?.id || null, contactType, sourceScreen, message, ipAddress: req.ip });
  const lead = await Lead.create({ vendor: vendor.id, customer: req.user?.id || null, listing: listing?.id || null, contactType, sourceScreen, message });
  await Vendor.updateOne({ _id: vendor.id }, { $inc: { totalLeads: 1, newLeads: 1 } });
  success(res, { eventId: event.id, leadCreated: true, leadId: lead.id }, 201);
});

exports.listListings = asyncHandler(async (req, res) => {
  const { page, limit, skip } = getPagination(req.query);
  const filter = { isActive: true, isDeleted: false };
  if (req.query.type) filter.listingType = req.query.type;
  if (req.query.category) filter.category = new RegExp(`^${escapeRegex(req.query.category)}$`, 'i');
  if (req.query.vendorId) filter.vendor = req.query.vendorId;
  const [listings, total] = await Promise.all([Listing.find(filter).populate({ path: 'vendor', match: { isActive: true, isProfileVerified: true }, select: 'businessName mainCategory location' }).sort({ createdAt: -1 }).skip(skip).limit(limit), Listing.countDocuments(filter)]);
  const visible = listings.filter((listing) => listing.vendor);
  success(res, { listings: visible.map((listing) => ({ ...serializeListing(listing), vendorName: listing.vendor.businessName })), ...paginationMeta(total, page, limit) });
});

exports.getListing = asyncHandler(async (req, res) => {
  const listing = await Listing.findOne({ _id: req.params.listingId, isActive: true, isDeleted: false }).populate({ path: 'vendor', match: { isActive: true, isProfileVerified: true }, select: 'businessName mainCategory phoneNumber location' });
  if (!listing?.vendor) throw new ApiError(404, 'Listing not found', 'NOT_FOUND');
  success(res, serializeListing(listing));
});
