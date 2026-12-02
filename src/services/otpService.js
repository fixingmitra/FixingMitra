const crypto = require('crypto');
const env = require('../config/env');
const ApiError = require('../utils/apiError');

// Provider boundary: add an SMS integration here without changing auth routes.
async function deliverOtp(phone, code) {
  if (env.OTP_PROVIDER === 'mock') {
    if (env.NODE_ENV === 'production') throw new ApiError(503, 'OTP delivery is not configured', 'SERVICE_UNAVAILABLE');
    console.info(`Development OTP created for ${phone}; use DEV_OTP_CODE configured in environment.`);
    return;
  }
  throw new ApiError(503, 'SMS provider integration is not configured yet', 'SERVICE_UNAVAILABLE');
}

function createOtp() {
  return env.OTP_PROVIDER === 'mock' ? env.DEV_OTP_CODE : String(crypto.randomInt(100000, 1000000));
}

module.exports = { deliverOtp, createOtp };
