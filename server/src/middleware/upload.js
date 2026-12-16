const multer = require('multer');
const env = require('../config/env');
const { ALLOWED_MIME_TYPES, buildStoredFileName } = require('../services/attachmentService');

const storage = env.isServerless
  ? multer.memoryStorage()
  : multer.diskStorage({
      destination: (_req, _file, cb) => {
        cb(null, env.uploadsDir);
      },
      filename: (_req, file, cb) => {
        cb(null, buildStoredFileName(file.mimetype, file.originalname));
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
