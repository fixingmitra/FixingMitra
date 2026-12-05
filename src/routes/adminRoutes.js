const express = require('express');
const controller = require('../controllers/adminController');
const requireAdmin = require('../middleware/adminAuth');
const router = express.Router();

router.use(requireAdmin);
router.get('/dashboard', controller.dashboard);
router.get('/vendors', controller.listVendors);
router.get('/users', controller.listUsers);
router.get('/reviews', controller.listReviews);
router.patch('/reviews/:reviewId', controller.updateReview);
router.get('/categories', controller.listCategories);
router.post('/categories', controller.createCategory);
router.patch('/categories/:categoryId', controller.updateCategory);
router.patch('/vendors/:vendorId/verify', controller.verifyVendor);
router.get('/vendors/:vendorId/documents/:documentType', controller.getVendorDocuments);

module.exports = router;
