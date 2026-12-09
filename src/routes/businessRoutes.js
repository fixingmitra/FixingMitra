const express = require('express');
const controller = require('../controllers/discoveryController');
const { optionalAuth } = require('../middleware/optionalAuth');
const { requireAuth, allowRoles } = require('../middleware/auth');
const router = express.Router();

router.get('/', controller.listBusinesses);
router.get('/nearby', controller.nearbyBusinesses);
router.get('/search', requireAuth, allowRoles('user'), controller.searchBusinesses);
router.get('/:businessId', optionalAuth, controller.getBusiness);
router.post('/:vendorId/view', optionalAuth, controller.trackView);

module.exports = router;
