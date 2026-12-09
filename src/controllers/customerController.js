const Favorite = require('../models/Favorite');
const Vendor = require('../models/Vendor');
const ApiError = require('../utils/apiError');
const asyncHandler = require('../utils/asyncHandler');
const { success } = require('../utils/apiResponse');
const { getPagination, paginationMeta } = require('../utils/pagination');
const { serializeVendor } = require('../services/vendorSerializer');
const Address = require('../models/Address');
const mongoose = require('mongoose');

async function activateAddress(userId, addressId) {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    await Address.updateMany({ user: userId, isActive: true }, { $set: { isActive: false } });
    try {
      const address = await Address.findOneAndUpdate(
        { _id: addressId, user: userId },
        { $set: { isActive: true } },
        { new: true, runValidators: true }
      );
      if (!address) throw new ApiError(404, 'Address not found', 'NOT_FOUND');
      return address;
    } catch (error) {
      if (error.code !== 11000 || attempt === 4) throw error;
    }
  }
  throw new ApiError(409, 'Could not select this address; please retry', 'ADDRESS_SELECTION_CONFLICT');
}

exports.createAddress = asyncHandler(async (req, res) => {
  const body = req.body || {};
  const hasNumberInput = (value) => typeof value === 'number' || (typeof value === 'string' && value.trim() !== '');
  const latitude = hasNumberInput(body.latitude) ? Number(body.latitude) : NaN;
  const longitude = hasNumberInput(body.longitude) ? Number(body.longitude) : NaN;
  const addressInput = body.fullAddress ?? body.address;
  const fullAddress = typeof addressInput === 'string' ? addressInput.trim() : '';

  if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90) {
    throw new ApiError(400, 'latitude must be a number between -90 and 90', 'VALIDATION_ERROR');
  }
  if (!Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
    throw new ApiError(400, 'longitude must be a number between -180 and 180', 'VALIDATION_ERROR');
  }
  if (typeof addressInput !== 'string' || fullAddress.length < 3 || fullAddress.length > 500) {
    throw new ApiError(400, 'fullAddress must contain between 3 and 500 characters', 'VALIDATION_ERROR');
  }

  const address = await Address.create({ user: req.user.id, latitude, longitude, fullAddress, isActive: false });
  try {
    const selectedAddress = await activateAddress(req.user.id, address.id);
    success(res, { address: selectedAddress }, 201);
  } catch (error) {
    await Address.deleteOne({ _id: address.id, user: req.user.id, isActive: false });
    throw error;
  }
});

exports.listAddresses = asyncHandler(async (req, res) => {
  let addresses = await Address.find({ user: req.user.id }).sort({ createdAt: -1 });
  if (addresses.length && !addresses.some((address) => address.isActive)) {
    await activateAddress(req.user.id, addresses[0].id);
    addresses = await Address.find({ user: req.user.id }).sort({ createdAt: -1 });
  }
  success(res, { addresses, total: addresses.length });
});

exports.selectAddress = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.addressId)) {
    throw new ApiError(400, 'addressId is invalid', 'VALIDATION_ERROR');
  }
  const address = await activateAddress(req.user.id, req.params.addressId);
  success(res, { address, message: 'Address selected successfully' });
});

exports.deleteAddress = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.addressId)) {
    throw new ApiError(400, 'addressId is invalid', 'VALIDATION_ERROR');
  }
  const address = await Address.findOneAndDelete({ _id: req.params.addressId, user: req.user.id });
  if (!address) throw new ApiError(404, 'Address not found', 'NOT_FOUND');
  let activeAddress = null;
  if (address.isActive) {
    const nextAddress = await Address.findOne({ user: req.user.id }).sort({ createdAt: -1 });
    if (nextAddress) activeAddress = await activateAddress(req.user.id, nextAddress.id);
  }
  success(res, { addressId: address.id, activeAddress, message: 'Address deleted successfully' });
});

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
