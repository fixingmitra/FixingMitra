const express = require('express');
const controller = require('../controllers/customerController');
const { requireAuth, allowRoles } = require('../middleware/auth');
const router = express.Router();

router.use(requireAuth, allowRoles('user'));
router.get('/profile', controller.getProfile);
router.put('/profile', controller.updateProfile);
router.get('/favorites', controller.getFavorites);
router.post('/favorites', controller.addFavorite);
router.delete('/favorites/:vendorId', controller.removeFavorite);

module.exports = router;
