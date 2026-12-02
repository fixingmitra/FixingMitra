const express = require('express');
const controller = require('../controllers/discoveryController');
const { optionalAuth } = require('../middleware/optionalAuth');
const router = express.Router();

router.get('/', controller.listBusinesses);
router.get('/nearby', controller.nearbyBusinesses);
router.get('/search', controller.searchBusinesses);
router.get('/:vendorId', controller.getBusiness);
router.post('/:vendorId/view', optionalAuth, controller.trackView);

module.exports = router;
