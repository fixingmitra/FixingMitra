const express = require('express');
const controller = require('../controllers/reviewController');
const { requireAuth, allowRoles } = require('../middleware/auth');
const router = express.Router();

router.get('/', controller.list);
router.post('/', requireAuth, allowRoles('user'), controller.create);

module.exports = router;
