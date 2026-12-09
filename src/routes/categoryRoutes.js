const express = require('express');
const controller = require('../controllers/categoryController');
const { requireAuth, allowRoles } = require('../middleware/auth');
const router = express.Router();

router.get('/', controller.list);
router.get('/:categoryId/businesses', requireAuth, allowRoles('user'), controller.businesses);
router.get('/:categoryId', controller.get);

module.exports = router;
