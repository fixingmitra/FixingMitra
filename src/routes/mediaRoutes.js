const express = require('express');
const controller = require('../controllers/mediaController');
const router = express.Router();

router.get('/:fileId', controller.getPublicImage);

module.exports = router;
