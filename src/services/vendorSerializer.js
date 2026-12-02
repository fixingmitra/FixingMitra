const { maskAadhaar } = require('../utils/crypto');
const { publicUrl } = require('./fileStorage');

function serializeVendor(vendor, { owner = false } = {}) {
  const value = vendor.toObject ? vendor.toObject() : { ...vendor };
  const lastFour = value.aadhaarLastFour || (vendor.aadhaarLastFour ?? null);
  for (const key of ['aadhaarEncrypted', 'aadhaarHash', 'aadhaarName', 'aadhaarLastFour', 'aadhaarFrontDocument', 'aadhaarBackDocument', 'verificationNotes', '__v']) delete value[key];
  for (const key of ['profilePhoto', 'businessLogo', 'businessCoverImage']) value[key] = publicUrl(value[key]);
  value.aadhaarNumber = maskAadhaar(lastFour);
  if (!owner) {
    delete value.user;
    value.phoneNumber = value.mobileNumber;
    delete value.mobileNumber;
    delete value.pinCode;
    delete value.totalLeads;
    delete value.newLeads;
    delete value.contactedLeads;
    delete value.completedLeads;
  }
  return value;
}

module.exports = { serializeVendor };
