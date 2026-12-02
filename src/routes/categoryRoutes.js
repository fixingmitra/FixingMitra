const express = require('express');
const controller = require('../controllers/categoryController');
const router = express.Router();

router.get('/', controller.list);
router.get('/:categoryId/businesses', controller.businesses);
router.get('/:categoryId', controller.get);

module.exports = router;
