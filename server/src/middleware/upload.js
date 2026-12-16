const multer = require('multer');
const crypto = require('crypto');
const path = require('path');
const env = require('../config/env');

const ALLOWED_MIME_TYPES = new Map([
  ['image/jpeg', '.jpg'],
  ['image/png', '.png'],
  ['image/webp', '.webp'],
  ['application/pdf', '.pdf'],
]);

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, env.uploadsDir);
  },
  filename: (_req, file, cb) => {
    const ext = ALLOWED_MIME_TYPES.get(file.mimetype) || path.extname(file.originalname).toLowerCase() || '.bin';
    const storedName = `${crypto.randomUUID()}${ext}`;
    cb(null, storedName);
  },
});

const uploadAttachment = multer({
  storage,
  limits: {
    fileSize: 5 * 1024 * 1024, // 5 MB
    files: 1,
  },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_MIME_TYPES.has(file.mimetype)) {
      return cb(new Error('Unsupported file type. Allowed formats: JPG, PNG, WebP, or PDF (max 5 MB).'));
    }
    return cb(null, true);
  },
});

module.exports = {
  uploadAttachment,
};
