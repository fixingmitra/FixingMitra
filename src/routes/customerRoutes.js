const express = require('express');
const controller = require('../controllers/customerController');
const emailVerificationController = require('../controllers/customerEmailVerificationController');
const homeController = require('../controllers/homeController');
const jobController = require('../controllers/customerJobController');
const { requireAuth, allowRoles } = require('../middleware/auth');
const { upload } = require('../middleware/upload');
const router = express.Router();

router.use(requireAuth);
router.post('/addresses', controller.createAddress);
router.get('/addresses', controller.listAddresses);
router.patch('/addresses/:addressId/active', controller.selectAddress);
router.delete('/addresses/:addressId', controller.deleteAddress);

router.use(allowRoles('user'));
router.get('/home', homeController.getHome);
router.get('/jobs/post-types', jobController.listPostTypes);
router.get('/jobs/nearby', jobController.nearby);
router.get('/jobs/search', jobController.search);
router.get('/jobs/:jobId', jobController.details);
router.get('/profile', controller.getProfile);
router.put('/profile', upload.single('profilePhoto'), controller.updateProfile);
router.post('/email-verification/request-otp', emailVerificationController.requestEmailOtp);
router.post('/email-verification/verify-otp', emailVerificationController.verifyEmailOtp);
router.get('/favorites', controller.getFavorites);
router.post('/favorites', controller.addFavorite);
router.delete('/favorites/:vendorId', controller.removeFavorite);

module.exports = router;
