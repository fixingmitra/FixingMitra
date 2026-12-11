const Favorite = require('../models/Favorite');
const Vendor = require('../models/Vendor');
const ApiError = require('../utils/apiError');
const asyncHandler = require('../utils/asyncHandler');
const { success } = require('../utils/apiResponse');
const { getPagination, paginationMeta } = require('../utils/pagination');
const { serializeVendor } = require('../services/vendorSerializer');
const Address = require('../models/Address');
const mongoose = require('mongoose');
const { saveFile, deleteFile, publicUrl } = require('../services/fileStorage');
const User = require('../models/User');

function serializeCustomerProfile(user) {
  return {
    id: user.id,
    phone: user.phone,
    mobileNumber: user.phone,
    countryCode: user.countryCode,
    name: user.name ?? null,
    email: user.email ?? null,
    isEmailVerified: Boolean(user.isEmailVerified),
    gender: user.gender ?? null,
    profilePhoto: publicUrl(user.profilePhoto),
    dateOfBirth: user.dateOfBirth ?? null,
    role: user.role,
    isActive: user.isActive,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt
  };
}

function isValidDateOnly(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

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

exports.getProfile = asyncHandler(async (req, res) => success(res, serializeCustomerProfile(req.user)));

exports.updateProfile = asyncHandler(async (req, res) => {
  const body = req.body || {};
  const allowedFields = new Set(['name', 'email', 'gender', 'dateOfBirth']);
  const unsupported = Object.keys(body).filter((field) => !allowedFields.has(field));
  if (unsupported.length) throw new ApiError(400, `Unsupported profile field(s): ${unsupported.join(', ')}`, 'VALIDATION_ERROR');
  if (Object.keys(body).length === 0 && !req.file) throw new ApiError(400, 'Provide at least one profile field or a profilePhoto image', 'VALIDATION_ERROR');

  const updates = {};
  if (body.name !== undefined) {
    if (typeof body.name !== 'string' || !body.name.trim() || body.name.trim().length > 100) throw new ApiError(400, 'name must contain between 1 and 100 characters', 'VALIDATION_ERROR');
    updates.name = body.name.trim();
  }
  if (body.email !== undefined) {
    if (typeof body.email !== 'string') throw new ApiError(400, 'email must be a string', 'VALIDATION_ERROR');
    const email = body.email.trim().toLowerCase();
    if (email && (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) throw new ApiError(400, 'email must be a valid email address', 'VALIDATION_ERROR');
    updates.email = email || null;
    if ((req.user.email || null) !== updates.email) {
      if (email && await User.exists({ email, _id: { $ne: req.user.id } })) throw new ApiError(409, 'This email is already associated with another account', 'EMAIL_IN_USE');
      updates.isEmailVerified = false;
    }
  }
  if (body.gender !== undefined) {
    if (body.gender !== null && body.gender !== '' && !['Male', 'Female', 'Other'].includes(body.gender)) throw new ApiError(400, 'gender must be Male, Female, or Other', 'VALIDATION_ERROR');
    updates.gender = body.gender || null;
  }
  if (body.dateOfBirth !== undefined) {
    if (body.dateOfBirth !== null && body.dateOfBirth !== '' && (typeof body.dateOfBirth !== 'string' || !isValidDateOnly(body.dateOfBirth))) {
      throw new ApiError(400, 'dateOfBirth must be a valid date in YYYY-MM-DD format', 'VALIDATION_ERROR');
    }
    if (body.dateOfBirth && body.dateOfBirth > new Date().toISOString().slice(0, 10)) throw new ApiError(400, 'dateOfBirth cannot be in the future', 'VALIDATION_ERROR');
    updates.dateOfBirth = body.dateOfBirth || null;
  }

  const previousPhoto = req.user.profilePhoto;
  let newPhoto;
  try {
    if (req.file) {
      newPhoto = await saveFile(req.file, { category: 'image', access: 'public', userId: String(req.user.id), kind: 'profilePhoto' });
      updates.profilePhoto = newPhoto;
    }
    Object.assign(req.user, updates);
    await req.user.save();
  } catch (error) {
    if (newPhoto) await deleteFile(newPhoto).catch(() => {});
    throw error;
  }
  if (newPhoto && previousPhoto && previousPhoto !== newPhoto) await deleteFile(previousPhoto).catch(() => {});
  success(res, serializeCustomerProfile(req.user));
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
