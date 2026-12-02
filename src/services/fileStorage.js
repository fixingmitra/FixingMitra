const crypto = require('crypto');
const mongoose = require('mongoose');
const { GridFSBucket, ObjectId } = require('mongodb');
const ApiError = require('../utils/apiError');

const BUCKET_NAME = 'fixingmitraMedia';

function getBucket() {
  const database = mongoose.connection.db;
  if (!database) throw new ApiError(503, 'MongoDB is not connected', 'STORAGE_UNAVAILABLE');
  return new GridFSBucket(database, { bucketName: BUCKET_NAME });
}

function safeExtension(mimetype) {
  return ({ 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp' })[mimetype] || '.bin';
}

async function saveFile(file, metadata) {
  if (!file?.buffer) throw new ApiError(400, 'Uploaded file is missing', 'UPLOAD_ERROR');
  const bucket = getBucket();
  const id = new ObjectId();
  const filename = `${crypto.randomUUID()}${safeExtension(file.mimetype)}`;
  await new Promise((resolve, reject) => {
    const uploadStream = bucket.openUploadStreamWithId(id, filename, {
      contentType: file.mimetype,
      metadata: { ...metadata, contentType: file.mimetype }
    });
    uploadStream.once('error', reject);
    uploadStream.once('finish', resolve);
    uploadStream.end(file.buffer);
  });
  return id.toString();
}

async function deleteFile(fileId) {
  if (!ObjectId.isValid(fileId)) return;
  try { await getBucket().delete(new ObjectId(fileId)); }
  catch (error) {
    if (error.code !== 26 && !/file not found/i.test(error.message)) throw error;
  }
}

async function findFile(fileId) {
  if (!ObjectId.isValid(fileId)) return null;
  return getBucket().find({ _id: new ObjectId(fileId) }).next();
}

async function sendFile(fileId, res, { access, category, vendorId } = {}) {
  const file = await findFile(fileId);
  if (!file) return false;
  const metadata = file.metadata || {};
  if ((access && metadata.access !== access) || (category && metadata.category !== category)) return false;
  if (vendorId && metadata.vendorId !== String(vendorId)) return false;

  res.status(200);
  res.type(metadata.contentType || 'application/octet-stream');
  res.set('X-Content-Type-Options', 'nosniff');
  res.set('Cache-Control', access === 'private' ? 'no-store' : 'public, max-age=86400');
  await new Promise((resolve, reject) => {
    const downloadStream = getBucket().openDownloadStream(new ObjectId(fileId));
    downloadStream.once('error', (error) => {
      if (res.headersSent) res.destroy(error);
      else reject(error);
    });
    res.once('finish', resolve);
    downloadStream.pipe(res);
  });
  return true;
}

function publicUrl(fileId) {
  return ObjectId.isValid(fileId) ? `/api/v1/media/${fileId}` : null;
}

function serializeListing(listing) {
  const value = listing?.toObject ? listing.toObject() : { ...listing };
  value.images = (value.images || []).map(publicUrl).filter(Boolean);
  return value;
}

module.exports = { saveFile, deleteFile, findFile, sendFile, publicUrl, serializeListing, BUCKET_NAME };
