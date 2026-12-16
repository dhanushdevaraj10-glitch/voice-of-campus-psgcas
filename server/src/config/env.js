const path = require('path');
const fs = require('fs');
const os = require('os');
const crypto = require('crypto');
require('dotenv').config({ path: path.resolve(__dirname, '../../.env') });

const isServerless = Boolean(
  process.env.NETLIFY || process.env.AWS_LAMBDA_FUNCTION_NAME || process.env.LAMBDA_TASK_ROOT
);

const dataDir = isServerless
  ? path.join(os.tmpdir(), 'voc-data')
  : path.resolve(__dirname, '../../data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const uploadsDir = isServerless
  ? path.join(os.tmpdir(), 'voc-uploads')
  : path.resolve(__dirname, '../../uploads');
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

function getOrCreateJwtSecret() {
  if (process.env.JWT_SECRET && process.env.JWT_SECRET.trim().length >= 32) {
    return process.env.JWT_SECRET.trim();
  }
  const secretFile = path.join(dataDir, '.jwt_secret');
  if (fs.existsSync(secretFile)) {
    const saved = fs.readFileSync(secretFile, 'utf8').trim();
    if (saved.length >= 32) return saved;
  }
  const generated = crypto.randomBytes(48).toString('hex');
  fs.writeFileSync(secretFile, generated, { mode: 0o600 });
  return generated;
}

const mongodbUri = (process.env.MONGODB_URI || '').trim();

module.exports = {
  isServerless,
  port: Number(process.env.PORT) || 5000,
  nodeEnv: process.env.NODE_ENV || 'development',
  clientOrigin:
    process.env.CLIENT_ORIGIN ||
    process.env.URL ||
    process.env.RENDER_EXTERNAL_URL ||
    'http://localhost:5173',
  dbDriver: mongodbUri ? 'mongodb' : 'sqlite',
  mongodbUri,
  sqlitePath: process.env.SQLITE_PATH
    ? path.resolve(__dirname, '../..', process.env.SQLITE_PATH)
    : path.join(dataDir, 'voice_of_campus.db'),
  dataDir,
  uploadsDir,
  jwtSecret: getOrCreateJwtSecret(),
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '12h',
  initialSetupKey: (process.env.INITIAL_SETUP_KEY || '').trim(),
  smtp: {
    host: (process.env.SMTP_HOST || '').trim(),
    port: Number(process.env.SMTP_PORT) || 587,
    secure: process.env.SMTP_SECURE === 'true',
    user: (process.env.SMTP_USER || '').trim(),
    pass: (process.env.SMTP_PASS || '').trim(),
    from: (process.env.SMTP_FROM || 'Voice of Campus - PSG CAS <noreply@psgcas.ac.in>').trim(),
  },
};
