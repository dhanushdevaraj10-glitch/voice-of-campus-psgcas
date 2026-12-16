const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const env = require('../config/env');

const ALLOWED_MIME_TYPES = new Map([
  ['image/jpeg', '.jpg'],
  ['image/png', '.png'],
  ['image/webp', '.webp'],
  ['application/pdf', '.pdf'],
]);

function buildStoredFileName(mimetype, originalname = '') {
  const ext = ALLOWED_MIME_TYPES.get(mimetype) || path.extname(originalname).toLowerCase() || '.bin';
  return `${crypto.randomUUID()}${ext}`;
}

function getBlobStore() {
  if (!env.isServerless) return null;
  try {
    const { getStore } = require('@netlify/blobs');
    const contextName = (process.env.CONTEXT || 'production').replace(/[^a-zA-Z0-9_-]/g, '-');
    const storeName = contextName === 'production' ? 'complaint-attachments' : `complaint-attachments-${contextName}`;
    return getStore(storeName);
  } catch {
    return null;
  }
}

async function saveAttachment(file) {
  if (!file) return null;
  // On non-serverless disk storage, Multer already wrote file.filename to env.uploadsDir.
  if (file.filename && file.path) {
    return file.filename;
  }

  const storedName = buildStoredFileName(file.mimetype, file.originalname);
  const store = getBlobStore();
  if (store && file.buffer) {
    try {
      await store.set(storedName, Uint8Array.from(file.buffer), {
        metadata: {
          originalName: String(file.originalname || storedName).slice(0, 200),
          mimeType: String(file.mimetype || 'application/octet-stream'),
        },
      });
      return storedName;
    } catch (err) {
      console.warn('[AttachmentService] Netlify Blobs write failed, falling back to local tmp:', err.message);
    }
  }

  if (file.buffer) {
    const fullPath = path.join(env.uploadsDir, path.basename(storedName));
    await fs.promises.writeFile(fullPath, file.buffer);
  }
  return storedName;
}

async function readAttachment(storedName) {
  if (!storedName) return null;
  const safeFileName = path.basename(storedName);
  const store = getBlobStore();

  if (store) {
    try {
      const arrayBuffer = await store.get(safeFileName, { type: 'arrayBuffer' });
      if (arrayBuffer) {
        return { buffer: Buffer.from(arrayBuffer) };
      }
    } catch (err) {
      console.warn('[AttachmentService] Netlify Blobs read failed, trying local fallback:', err.message);
    }
  }

  const fullPath = path.join(env.uploadsDir, safeFileName);
  if (!fs.existsSync(fullPath)) {
    return null;
  }
  return { filePath: fullPath };
}

async function deleteAttachment(storedName, localPath = null) {
  if (localPath && fs.existsSync(localPath)) {
    fs.unlinkSync(localPath);
  }
  if (!storedName) return;

  const safeFileName = path.basename(storedName);
  const store = getBlobStore();
  if (store) {
    try {
      await store.delete(safeFileName);
    } catch {
      // Ignore cleanup errors
    }
  }
  const fullPath = path.join(env.uploadsDir, safeFileName);
  if (fs.existsSync(fullPath)) {
    fs.unlinkSync(fullPath);
  }
}

module.exports = {
  ALLOWED_MIME_TYPES,
  buildStoredFileName,
  saveAttachment,
  readAttachment,
  deleteAttachment,
};
