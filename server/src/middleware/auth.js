const jwt = require('jsonwebtoken');
const env = require('../config/env');
const { getDb } = require('../db');

function signAuthToken(user, accountType) {
  return jwt.sign(
    {
      sub: user.id,
      accountType, // 'student' | 'admin'
      role: accountType === 'admin' ? user.role : 'student',
      tokenVersion: user.tokenVersion,
    },
    env.jwtSecret,
    { expiresIn: env.jwtExpiresIn }
  );
}

function setAuthCookie(res, token) {
  res.cookie('voc_token', token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.nodeEnv === 'production',
    maxAge: 12 * 60 * 60 * 1000,
    path: '/',
  });
}

function clearAuthCookie(res) {
  res.clearCookie('voc_token', {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.nodeEnv === 'production',
    path: '/',
  });
}

function extractToken(req) {
  if (req.cookies && req.cookies.voc_token) {
    return req.cookies.voc_token;
  }
  const authHeader = req.headers.authorization || '';
  if (authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  return null;
}

async function requireAuth(req, res, next) {
  try {
    const token = extractToken(req);
    if (!token) {
      return res.status(401).json({ error: 'Authentication required. Please log in.' });
    }
    let decoded;
    try {
      decoded = jwt.verify(token, env.jwtSecret);
    } catch {
      return res.status(401).json({ error: 'Session expired or invalid. Please log in again.' });
    }

    const db = getDb();
    if (decoded.accountType === 'student') {
      const student = await db.findStudentById(decoded.sub);
      if (!student || !student.isActive || student.tokenVersion !== decoded.tokenVersion) {
        return res.status(401).json({ error: 'Session is no longer valid. Please log in again.' });
      }
      req.user = {
        id: student.id,
        accountType: 'student',
        role: 'student',
        username: student.rollNumber,
        rollNumber: student.rollNumber,
        fullName: student.fullName,
        email: student.email,
        departmentId: student.departmentId,
        batchYear: student.batchYear,
      };
      return next();
    }

    if (decoded.accountType === 'admin') {
      const admin = await db.findAdminById(decoded.sub);
      if (!admin || !admin.isActive || admin.tokenVersion !== decoded.tokenVersion) {
        return res.status(401).json({ error: 'Admin session is no longer valid. Please log in again.' });
      }
      req.user = {
        id: admin.id,
        accountType: 'admin',
        role: admin.role,
        username: admin.username,
        fullName: admin.fullName,
        email: admin.email,
        designation: admin.designation,
        departmentId: admin.departmentId,
      };
      return next();
    }

    return res.status(401).json({ error: 'Invalid session account type.' });
  } catch (err) {
    return next(err);
  }
}

function requireStudent(req, res, next) {
  if (!req.user || req.user.accountType !== 'student') {
    return res.status(403).json({ error: 'Student account access required.' });
  }
  return next();
}

function requireAdmin(req, res, next) {
  if (!req.user || req.user.accountType !== 'admin') {
    return res.status(403).json({ error: 'Administrator access required.' });
  }
  return next();
}

function requireSuperAdmin(req, res, next) {
  if (!req.user || req.user.accountType !== 'admin' || req.user.role !== 'super_admin') {
    return res.status(403).json({ error: 'Super Administrator privileges required for this action.' });
  }
  return next();
}

module.exports = {
  signAuthToken,
  setAuthCookie,
  clearAuthCookie,
  requireAuth,
  requireStudent,
  requireAdmin,
  requireSuperAdmin,
};
