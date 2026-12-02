const Vendor = require('../models/Vendor');
const ApiError = require('../utils/apiError');
const asyncHandler = require('../utils/asyncHandler');
const { success } = require('../utils/apiResponse');
const { sendFile } = require('../services/fileStorage');

exports.verifyVendor = asyncHandler(async (req, res) => {
  const { status, notes } = req.body;
  if (!['approved','rejected'].includes(status)) throw new ApiError(400, 'status must be approved or rejected', 'VALIDATION_ERROR');
  const vendor = await Vendor.findById(req.params.vendorId);
  if (!vendor) throw new ApiError(404, 'Vendor not found', 'NOT_FOUND');
  vendor.verificationStatus = status;
  vendor.isProfileVerified = status === 'approved';
  vendor.isAadhaarVerified = status === 'approved';
  vendor.verificationNotes = notes;
  await vendor.save();
  success(res, { vendorId: vendor.id, verificationStatus: vendor.verificationStatus, isProfileVerified: vendor.isProfileVerified });
});

exports.getVendorDocuments = asyncHandler(async (req, res) => {
  const documentType = req.params.documentType;
  if (!['front', 'back'].includes(documentType)) throw new ApiError(400, 'documentType must be front or back', 'VALIDATION_ERROR');
  const vendor = await Vendor.findById(req.params.vendorId).select('+aadhaarFrontDocument +aadhaarBackDocument +aadhaarLastFour');
  if (!vendor) throw new ApiError(404, 'Vendor not found', 'NOT_FOUND');
  const fileId = documentType === 'front' ? vendor.aadhaarFrontDocument : vendor.aadhaarBackDocument;
  const sent = await sendFile(fileId, res, { access: 'private', category: 'identity-document', vendorId: vendor.id });
  if (!sent) throw new ApiError(404, 'Document not found', 'NOT_FOUND');
});
