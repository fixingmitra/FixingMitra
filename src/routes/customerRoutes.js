const express = require('express');
const controller = require('../controllers/customerController');
const emailVerificationController = require('../controllers/customerEmailVerificationController');
const homeController = require('../controllers/homeController');
const jobController = require('../controllers/customerJobController');
const { requireAuth, allowRoles } = require('../middleware/auth');
const { upload } = require('../middleware/upload');
const rateLimit = require('express-rate-limit');
const router = express.Router();

function emailOtpLimiter(limit, message) {
  return rateLimit({
    windowMs: 15 * 60_000,
    limit,
    keyGenerator: (req) => String(req.user.id),
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    handler: (req, res) => res.status(429).json({
      success: false,
      error: { code: 'RATE_LIMITED', message },
      timestamp: new Date().toISOString()
    })
  });
}

const requestEmailOtpLimiter = emailOtpLimiter(3, 'Too many email verification code requests; try again later');
const verifyEmailOtpLimiter = emailOtpLimiter(10, 'Too many email verification attempts; try again later');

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
router.post('/email-verification/request-otp', requestEmailOtpLimiter, emailVerificationController.requestEmailOtp);
router.post('/email-verification/verify-otp', verifyEmailOtpLimiter, emailVerificationController.verifyEmailOtp);
router.get('/favorites', controller.getFavorites);
router.post('/favorites', controller.addFavorite);
router.delete('/favorites/:vendorId', controller.removeFavorite);

module.exports = router;
