const express = require('express');
const controller = require('../controllers/adminController');
const requireAdmin = require('../middleware/adminAuth');
const router = express.Router();

router.use(requireAdmin);
router.patch('/vendors/:vendorId/verify', controller.verifyVendor);
router.get('/vendors/:vendorId/documents/:documentType', controller.getVendorDocuments);

module.exports = router;
