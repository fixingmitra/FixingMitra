const Vendor = require('../models/Vendor');
const Favorite = require('../models/Favorite');
const Address = require('../models/Address');
const ApiError = require('../utils/apiError');

const EARTH_RADIUS_KM = 6371.0088;
const SEARCH_RADIUS_METERS = 40_000;

async function getUserLocation(userId) {
  let address = await Address.findOne({ user: userId, isActive: true }).sort({ createdAt: -1 });
  if (!address) {
    address = await Address.findOne({ user: userId }).sort({ createdAt: -1 });
    if (address) {
      await Address.updateMany({ user: userId, isActive: true }, { $set: { isActive: false } });
      address = await Address.findOneAndUpdate({ _id: address._id, user: userId }, { $set: { isActive: true } }, { new: true });
    }
  }
  if (!address) throw new ApiError(404, 'Save an address before requesting nearby businesses', 'ADDRESS_NOT_FOUND');
  return address;
}

function distanceKm(lat1, lon1, lat2, lon2) {
  const toRadians = (degrees) => degrees * Math.PI / 180;
  const dLat = toRadians(lat2 - lat1);
  const dLon = toRadians(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRadians(lat1)) * Math.cos(toRadians(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function parseTime(value) {
  if (!value) return null;
  const match = String(value).trim().match(/^(\d{1,2}):(\d{2})(?:\s*(AM|PM))?$/i);
  if (!match) return null;
  let hour = Number(match[1]);
  const minute = Number(match[2]);
  const meridiem = match[3]?.toUpperCase();
  if (minute > 59 || hour > (meridiem ? 12 : 23) || (meridiem && hour < 1)) return null;
  if (meridiem) hour = (hour % 12) + (meridiem === 'PM' ? 12 : 0);
  return hour * 60 + minute;
}

function currentIndiaTime(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Kolkata', weekday: 'long', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(now);
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return { day: values.weekday, minute: Number(values.hour) * 60 + Number(values.minute) };
}

function isBusinessOpen(vendor, now) {
  if (!vendor.isActive || vendor.isAvailable === false || vendor.isTemporarilyClosed) return false;
  const { day, minute } = currentIndiaTime(now);
  const normalizedDay = day.toLowerCase();
  const holidays = (vendor.weeklyHolidays || []).map((value) => String(value).toLowerCase());
  if (holidays.includes(normalizedDay)) return false;
  const workingDays = vendor.workingDays || [];
  if (workingDays.length && !workingDays.some((value) => String(value).toLowerCase() === normalizedDay)) return false;
  if (vendor.isOpen24Hours) return true;

  let opening = parseTime(vendor.openingTime);
  let closing = parseTime(vendor.closingTime);
  if ((opening == null || closing == null) && vendor.workingHours) {
    const range = String(vendor.workingHours).split(/\s*(?:-|–|to)\s*/i);
    if (range.length === 2) {
      opening = parseTime(range[0]);
      closing = parseTime(range[1]);
    }
  }
  if (opening == null || closing == null) return true;
  return closing >= opening ? minute >= opening && minute < closing : minute >= opening || minute < closing;
}

function addressText(vendor) {
  return [vendor.address, vendor.area, vendor.city, vendor.state, vendor.pinCode].filter(Boolean).join(', ');
}

function toBusinessCard(vendor, { latitude, longitude, favoriteIds, now }) {
  const [businessLongitude, businessLatitude] = vendor.location?.coordinates || [];
  const metersAwayKm = Number.isFinite(businessLatitude) && Number.isFinite(businessLongitude)
    ? distanceKm(latitude, longitude, businessLatitude, businessLongitude)
    : null;
  const isOpen = isBusinessOpen(vendor, now);
  return {
    id: vendor.id,
    image: vendor.businessCoverImage || vendor.businessLogo || vendor.profilePhoto || null,
    name: vendor.businessName,
    category: vendor.mainCategory,
    businessType: vendor.role,
    averageRating: vendor.averageRating || 0,
    reviewCount: vendor.totalReviews || 0,
    openStatus: isOpen ? 'open' : 'closed',
    isOpen,
    description: vendor.businessDescription || '',
    address: addressText(vendor),
    location: { latitude: businessLatitude ?? null, longitude: businessLongitude ?? null },
    distanceKm: metersAwayKm == null ? null : Math.round(metersAwayKm * 10) / 10,
    isFavorite: favoriteIds.has(String(vendor._id))
  };
}

async function findNearbyVendors({ address, category, search }) {
  const { latitude, longitude } = address;
  const filter = {
    isActive: true,
    isProfileVerified: true,
    location: {
      $nearSphere: {
        $geometry: { type: 'Point', coordinates: [longitude, latitude] },
        $maxDistance: SEARCH_RADIUS_METERS
      }
    }
  };
  if (category) filter.mainCategory = new RegExp(`^${escapeRegex(category)}$`, 'i');
  if (search) {
    const term = new RegExp(escapeRegex(search), 'i');
    filter.$or = [{ businessName: term }, { mainCategory: term }, { subCategories: term }];
  }
  return Vendor.find(filter);
}

async function findNearbyBusinessCards({ userId, address, category, search }) {
  const { latitude, longitude } = address;
  const vendors = await findNearbyVendors({ address, category, search });
  const ids = vendors.map((vendor) => vendor._id);
  const favorites = await Favorite.find({ customer: userId, vendor: { $in: ids } }).select('vendor').lean();
  const favoriteIds = new Set(favorites.map((item) => String(item.vendor)));
  const now = new Date();
  return vendors.map((vendor) => toBusinessCard(vendor, { latitude, longitude, favoriteIds, now }));
}

async function getBusinessFavorite(userId, vendorId) {
  if (!userId) return false;
  return Boolean(await Favorite.exists({ customer: userId, vendor: vendorId }));
}

function escapeRegex(value) { return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }

module.exports = { getUserLocation, findNearbyVendors, findNearbyBusinessCards, getBusinessFavorite };
