const express = require('express');
const controller = require('../controllers/contentController');
const router = express.Router();

router.get('/:contentType', controller.getPage);

module.exports = router;
