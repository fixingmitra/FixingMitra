const ApiError = require('./apiError');

function normalizePhone(phone, countryCode = '+91') {
  const digits = String(phone || '').replace(/\D/g, '');
  if (!/^\d{10}$/.test(digits)) throw new ApiError(400, 'Phone must contain 10 digits', 'VALIDATION_ERROR');
  return `${countryCode.startsWith('+') ? countryCode : `+${countryCode}`}${digits}`;
}

module.exports = { normalizePhone };
