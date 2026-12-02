const express = require('express');
const controller = require('../controllers/discoveryController');
const { optionalAuth } = require('../middleware/optionalAuth');
const router = express.Router();

router.post('/contact-events', optionalAuth, controller.createContactEvent);
router.get('/listings', controller.listListings);
router.get('/listings/:listingId', controller.getListing);

module.exports = router;
