const ContentPage = require('../models/ContentPage');
const ApiError = require('../utils/apiError');
const asyncHandler = require('../utils/asyncHandler');
const { success } = require('../utils/apiResponse');

const CONTENT_TYPES = ['about-us', 'privacy-policy', 'terms-and-conditions'];

function validateContentType(contentType) {
  if (!CONTENT_TYPES.includes(contentType)) throw new ApiError(404, 'Content page not found', 'NOT_FOUND');
}

function validateSections(value) {
  if (!Array.isArray(value)) throw new ApiError(400, 'sections must be an array', 'VALIDATION_ERROR');
  return value.map((section, index) => {
    if (!section || typeof section !== 'object' || Array.isArray(section)) {
      throw new ApiError(400, `sections[${index}] must be an object`, 'VALIDATION_ERROR');
    }
    if (typeof section.heading !== 'string' || !section.heading.trim() || section.heading.trim().length > 150) {
      throw new ApiError(400, `sections[${index}].heading is required and must be at most 150 characters`, 'VALIDATION_ERROR');
    }
    if (typeof section.description !== 'string' || !section.description.trim() || section.description.trim().length > 10_000) {
      throw new ApiError(400, `sections[${index}].description is required and must be at most 10000 characters`, 'VALIDATION_ERROR');
    }
    const displayOrder = section.displayOrder === undefined ? index : section.displayOrder;
    if (typeof displayOrder !== 'number' || !Number.isInteger(displayOrder) || displayOrder < 0) {
      throw new ApiError(400, `sections[${index}].displayOrder must be a non-negative integer`, 'VALIDATION_ERROR');
    }
    return { heading: section.heading.trim(), description: section.description.trim(), displayOrder };
  });
}

exports.getPage = asyncHandler(async (req, res) => {
  validateContentType(req.params.contentType);
  const page = await ContentPage.findOne({ contentType: req.params.contentType }).lean();
  success(res, { contentType: req.params.contentType, sections: page?.sections || [] });
});

exports.replacePage = asyncHandler(async (req, res) => {
  validateContentType(req.params.contentType);
  const sections = validateSections(req.body?.sections);
  const page = await ContentPage.findOneAndUpdate(
    { contentType: req.params.contentType },
    { $set: { contentType: req.params.contentType, sections } },
    { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true }
  ).lean();
  success(res, { contentType: page.contentType, sections: page.sections });
});
