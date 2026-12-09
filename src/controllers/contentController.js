const ContentPage = require('../models/ContentPage');
const ApiError = require('../utils/apiError');
const asyncHandler = require('../utils/asyncHandler');
const { success } = require('../utils/apiResponse');

const CONTENT_TYPES = ['about-us', 'privacy-policy', 'terms-and-conditions'];

exports.getPage = asyncHandler(async (req, res) => {
  const { contentType } = req.params;
  if (!CONTENT_TYPES.includes(contentType)) throw new ApiError(404, 'Content page not found', 'NOT_FOUND');
  const page = await ContentPage.findOne({ contentType }).lean();
  const sections = (page?.sections || [])
    .slice()
    .sort((a, b) => a.displayOrder - b.displayOrder)
    .map(({ heading, description }) => ({ heading, description }));
  success(res, { contentType, sections });
});

exports.getContentTypes = CONTENT_TYPES;
