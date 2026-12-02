const multer = require('multer');
const env = require('../config/env');
const ApiError = require('../utils/apiError');

// Keep small uploads in memory until they are written directly to MongoDB GridFS.
const allowedTypes = new Set(['image/jpeg', 'image/png', 'image/webp']);
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: env.MAX_UPLOAD_MB * 1024 * 1024, files: 12 },
  fileFilter(req, file, callback) {
    if (!allowedTypes.has(file.mimetype)) return callback(new ApiError(400, 'Only JPEG, PNG, and WebP images are allowed', 'UPLOAD_ERROR'));
    callback(null, true);
  }
});

module.exports = { upload };
