function success(res, data, statusCode = 200, extra = {}) {
  return res.status(statusCode).json({ success: true, data, ...extra, timestamp: new Date().toISOString() });
}

module.exports = { success };
