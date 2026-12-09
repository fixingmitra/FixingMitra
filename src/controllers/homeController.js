const Banner = require('../models/Banner');
const Category = require('../models/Category');
const asyncHandler = require('../utils/asyncHandler');
const { success } = require('../utils/apiResponse');
const { getUserLocation, findNearbyBusinessCards } = require('../services/nearbyBusinesses');

exports.getHome = asyncHandler(async (req, res) => {
  const address = await getUserLocation(req.user.id);
  const [banners, categories, businesses] = await Promise.all([
    Banner.find({ isActive: true }).sort({ sortOrder: 1, createdAt: -1 }).lean(),
    Category.find({ isActive: true }).sort({ groupName: 1, name: 1 }).lean(),
    findNearbyBusinessCards({ userId: req.user.id, address })
  ]);

  success(res, {
    banners: banners.map((banner) => ({
      id: String(banner._id),
      image: banner.image,
      title: banner.title,
      description: banner.description || '',
      [banner.navigationType]: banner.navigationTarget
    })),
    categories: categories.map((category) => ({ id: String(category._id), image: category.image || null, title: category.name })),
    businesses,
    location: { latitude: address.latitude, longitude: address.longitude, address: address.fullAddress }
  });
});
