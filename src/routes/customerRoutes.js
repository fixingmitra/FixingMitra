const express = require('express');
const controller = require('../controllers/customerController');
const homeController = require('../controllers/homeController');
const { requireAuth, allowRoles } = require('../middleware/auth');
const router = express.Router();

router.use(requireAuth);
router.post('/addresses', controller.createAddress);
router.get('/addresses', controller.listAddresses);
router.patch('/addresses/:addressId/active', controller.selectAddress);
router.delete('/addresses/:addressId', controller.deleteAddress);

router.use(allowRoles('user'));
router.get('/home', homeController.getHome);
router.get('/profile', controller.getProfile);
router.put('/profile', controller.updateProfile);
router.get('/favorites', controller.getFavorites);
router.post('/favorites', controller.addFavorite);
router.delete('/favorites/:vendorId', controller.removeFavorite);

module.exports = router;
