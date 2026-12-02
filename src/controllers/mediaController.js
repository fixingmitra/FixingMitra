const ApiError = require('../utils/apiError');
const asyncHandler = require('../utils/asyncHandler');
const { sendFile } = require('../services/fileStorage');

exports.getPublicImage = asyncHandler(async (req, res) => {
  const sent = await sendFile(req.params.fileId, res, { access: 'public', category: 'image' });
  if (!sent) throw new ApiError(404, 'Image not found', 'NOT_FOUND');
});
