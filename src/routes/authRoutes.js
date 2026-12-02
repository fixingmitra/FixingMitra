const express = require('express');
const controller = require('../controllers/authController');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();
router.post('/login', controller.login);
router.post('/verify-otp', controller.verifyOtp);
router.post('/resend-otp', controller.resendOtp);
router.post('/refresh-token', controller.refreshToken);
router.post('/logout', requireAuth, controller.logout);
router.patch('/role', requireAuth, controller.selectRole);

module.exports = router;
