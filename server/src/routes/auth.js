const express = require('express');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const { z } = require('zod');
const rateLimit = require('express-rate-limit');
const { getDb } = require('../db');
const env = require('../config/env');
const { isEmailConfigured, sendNotificationEmail } = require('../services/emailService');
const { signAuthToken, setAuthCookie, clearAuthCookie, requireAuth } = require('../middleware/auth');
const { publicStudent, publicAdmin } = require('../utils/sanitize');

const router = express.Router();

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) =>
    req.ip || req.headers['x-nf-client-connection-ip'] || req.headers['x-forwarded-for'] || 'anonymous',
  message: { error: 'Too many authentication attempts. Please try again in 15 minutes.' },
});

const setupAdminSchema = z.object({
  username: z
    .string()
    .trim()
    .min(3, 'Admin username must be at least 3 characters')
    .max(24, 'Admin username must be at most 24 characters')
    .regex(/^[A-Za-z0-9_-]+$/, 'Username may only contain letters, numbers, underscores, or hyphens'),
  fullName: z.string().trim().min(2, 'Full name is required').max(100),
  email: z.string().trim().email('Valid email address is required'),
  designation: z.string().trim().min(2).max(80).default('Chief Administrator'),
  password: z.string().min(8, 'Password must be at least 8 characters').max(128),
  setupKey: z.string().optional(),
});

const registerStudentSchema = z.object({
  rollNumber: z
    .string()
    .trim()
    .min(4, 'Roll number must be at least 4 characters')
    .max(20, 'Roll number must be at most 20 characters')
    .regex(/^[A-Za-z0-9]+$/, 'Roll number must be alphanumeric (e.g., 24BCC501)'),
  fullName: z.string().trim().min(2, 'Full name is required').max(100),
  email: z.string().trim().email('Valid email address is required'),
  phone: z.string().trim().max(20).optional().default(''),
  departmentId: z.string().trim().min(1, 'Department is required'),
  batchYear: z.string().trim().min(4, 'Batch year is required').max(12),
  password: z.string().min(8, 'Password must be at least 8 characters').max(128),
});

const loginSchema = z.object({
  username: z.string().trim().min(2, 'Username / Roll Number is required').max(50),
  email: z.string().trim().email().optional().or(z.literal('')),
  password: z.string().min(1, 'Password is required').max(128),
  accountType: z.enum(['auto', 'student', 'admin']).optional().default('auto'),
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required'),
  newPassword: z.string().min(8, 'New password must be at least 8 characters').max(128),
});

router.get('/setup-status', async (_req, res, next) => {
  try {
    const db = getDb();
    const adminCount = await db.countAdmins();
    res.json({
      needsInitialAdmin: adminCount === 0,
      requiresSetupKey: Boolean(env.initialSetupKey),
      emailConfigured: isEmailConfigured(),
      dbDriver: env.dbDriver,
    });
  } catch (err) {
    next(err);
  }
});

router.post('/setup-admin', authLimiter, async (req, res, next) => {
  try {
    const db = getDb();
    const adminCount = await db.countAdmins();
    if (adminCount > 0) {
      return res.status(403).json({
        error: 'Initial administrator setup is already completed. Additional admins must be created by an authorized administrator.',
      });
    }

    const parsed = setupAdminSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid input' });
    }

    const data = parsed.data;
    if (env.initialSetupKey && data.setupKey !== env.initialSetupKey) {
      return res.status(403).json({ error: 'Invalid initial setup key.' });
    }

    const passwordHash = await bcrypt.hash(data.password, 12);
    const admin = await db.createAdmin({
      username: data.username.toUpperCase(),
      fullName: data.fullName,
      email: data.email.toLowerCase(),
      designation: data.designation,
      role: 'super_admin',
      passwordHash,
      createdByAdminId: null,
    });

    await db.createAuditLog({
      actorId: admin.id,
      actorRole: 'super_admin',
      actorUsername: admin.username,
      action: 'INITIAL_ADMIN_SETUP',
      targetType: 'admin',
      targetId: admin.id,
      details: { username: admin.username, email: admin.email },
      ipAddress: req.ip,
    });

    const token = signAuthToken(admin, 'admin');
    setAuthCookie(res, token);
    const depts = await db.listDepartments();
    const deptMap = new Map(depts.map((d) => [d.id, d]));

    res.status(201).json({
      message: 'Initial administrator account created successfully.',
      accountType: 'admin',
      user: publicAdmin(admin, deptMap),
    });
  } catch (err) {
    next(err);
  }
});

const registerAdminSchema = z.object({
  authorizingUsername: z.string().trim().min(3).max(24).default('PSGCAS'),
  authorizingEmail: z.string().trim().email().optional().or(z.literal('')),
  authorizingPassword: z.string().min(1, 'Existing PSGCAS admin password is required to approve registration').max(128),
  username: z.literal('PSGCAS').optional().default('PSGCAS'),
  fullName: z.string().trim().min(2, 'Full name is required').max(100),
  email: z.string().trim().email('Valid email address is required'),
  designation: z.string().trim().min(2).max(80).default('Administrator'),
  role: z.enum(['super_admin', 'admin', 'department_admin']).default('admin'),
  password: z.string().min(8, 'Password must be at least 8 characters').max(128),
});

router.post('/register-admin', authLimiter, async (req, res, next) => {
  try {
    const db = getDb();
    const lockKey = `admin_reg_ip:${req.ip || 'unknown'}`;
    const lock = await db.getLoginLockout(lockKey);
    if (lock && lock.lockedUntil) {
      const minsLeft = Math.max(1, Math.ceil((new Date(lock.lockedUntil).getTime() - Date.now()) / 60000));
      return res.status(429).json({
        error: `Too many failed admin approval attempts. Locked for ${minsLeft} minute(s).`,
      });
    }

    const bodyWithFixedUsername = { ...req.body, username: 'PSGCAS' };
    const parsed = registerAdminSchema.safeParse(bodyWithFixedUsername);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid admin registration data' });
    }

    const data = parsed.data;
    const authCandidates = await db.findAdminsByUsername(data.authorizingUsername.toUpperCase());
    const eligibleAuthAdmins = authCandidates.filter(
      (a) =>
        a.isActive &&
        ['super_admin', 'admin'].includes(a.role) &&
        (!data.authorizingEmail || a.email === data.authorizingEmail.toLowerCase())
    );

    let authAdmin = null;
    for (const candidate of eligibleAuthAdmins) {
      if (await bcrypt.compare(data.authorizingPassword, candidate.passwordHash)) {
        authAdmin = candidate;
        break;
      }
    }

    if (!authAdmin) {
      const lockState = await db.recordFailedLoginAttempt(lockKey, { maxAttempts: 5, lockoutMinutes: 15 });
      await db.createAuditLog({
        actorId: 'anonymous',
        actorRole: 'anonymous',
        actorUsername: 'PSGCAS',
        action: lockState.lockedUntil ? 'ADMIN_REGISTER_LOCKED' : 'ADMIN_REGISTER_FAILED',
        targetType: 'admin',
        targetId: null,
        details: { attemptedEmail: data.email.toLowerCase(), failedAttempts: lockState.failedAttempts },
        ipAddress: req.ip,
      });
      if (lockState.lockedUntil) {
        return res.status(429).json({ error: 'Too many failed admin approval attempts. Locked for 15 minutes.' });
      }
      return res.status(403).json({
        error: `Existing PSGCAS admin password is incorrect. (${5 - lockState.failedAttempts} attempt(s) remaining.)`,
      });
    }

    await db.clearLoginLockout(lockKey);

    if (data.role === 'super_admin' && authAdmin.role !== 'super_admin') {
      return res.status(403).json({ error: 'Only a Super Administrator can approve another Super Administrator.' });
    }

    const newUsername = 'PSGCAS';
    const newEmail = data.email.toLowerCase();

    if (await db.findAdminByEmail(newEmail)) {
      return res.status(409).json({ error: 'An admin account with this email already exists.' });
    }

    const passwordHash = await bcrypt.hash(data.password, 12);
    const created = await db.createAdmin({
      username: newUsername,
      fullName: data.fullName,
      email: newEmail,
      designation: data.designation,
      role: data.role,
      passwordHash,
      createdByAdminId: authAdmin.id,
    });

    await db.createAuditLog({
      actorId: authAdmin.id,
      actorRole: authAdmin.role,
      actorUsername: `${authAdmin.username} (${authAdmin.email})`,
      action: 'ADMIN_CREATED',
      targetType: 'admin',
      targetId: created.id,
      details: { createdUsername: created.username, createdEmail: created.email, role: created.role, via: 'admin_portal_registration' },
      ipAddress: req.ip,
    });

    const token = signAuthToken(created, 'admin');
    setAuthCookie(res, token);
    const depts = await db.listDepartments();
    const deptMap = new Map(depts.map((d) => [d.id, d]));

    res.status(201).json({
      message: `Administrator account ${created.username} (${created.email}) created successfully.`,
      accountType: 'admin',
      user: publicAdmin(created, deptMap),
    });
  } catch (err) {
    next(err);
  }
});

router.post('/register-student', authLimiter, async (req, res, next) => {
  try {
    const parsed = registerStudentSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid registration data' });
    }

    const db = getDb();
    const data = parsed.data;
    const rollNumber = data.rollNumber.toUpperCase();
    const email = data.email.toLowerCase();

    const dept = await db.findDepartmentById(data.departmentId);
    if (!dept || !dept.isActive) {
      return res.status(400).json({ error: 'Selected department does not exist or is inactive.' });
    }

    if (await db.findStudentByRollNumber(rollNumber)) {
      return res.status(409).json({ error: `Roll number ${rollNumber} is already registered.` });
    }
    if (await db.findStudentByEmail(email)) {
      return res.status(409).json({ error: 'An account with this email address already exists.' });
    }
    if (await db.findAdminByUsername(rollNumber)) {
      return res.status(409).json({ error: 'This identifier is reserved.' });
    }

    const passwordHash = await bcrypt.hash(data.password, 12);
    const student = await db.createStudent({
      rollNumber,
      fullName: data.fullName,
      email,
      phone: data.phone || '',
      departmentId: dept.id,
      batchYear: data.batchYear,
      passwordHash,
    });

    await db.createAuditLog({
      actorId: student.id,
      actorRole: 'student',
      actorUsername: student.rollNumber,
      action: 'STUDENT_REGISTERED',
      targetType: 'student',
      targetId: student.id,
      details: { rollNumber: student.rollNumber, departmentCode: dept.code },
      ipAddress: req.ip,
    });

    const token = signAuthToken(student, 'student');
    setAuthCookie(res, token);
    const depts = await db.listDepartments();
    const deptMap = new Map(depts.map((d) => [d.id, d]));

    res.status(201).json({
      message: 'Student account registered successfully.',
      accountType: 'student',
      user: publicStudent(student, deptMap),
    });
  } catch (err) {
    next(err);
  }
});

router.post('/login', authLimiter, async (req, res, next) => {
  try {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid login request' });
    }

    const { username, email, password, accountType } = parsed.data;
    const normalized = username.trim().toUpperCase();
    const normalizedEmail = email ? email.trim().toLowerCase() : '';
    const db = getDb();

    const MAX_ATTEMPTS = 5;
    const LOCKOUT_MINUTES = 15;
    const adminLockKey = normalizedEmail ? `admin_email:${normalizedEmail}` : `admin_ip:${req.ip || 'unknown'}`;
    const studentLockKey = `student:${normalized}:${req.ip || 'unknown'}`;

    if (accountType === 'admin') {
      const lock = await db.getLoginLockout(adminLockKey);
      if (lock && lock.lockedUntil) {
        const minsLeft = Math.max(1, Math.ceil((new Date(lock.lockedUntil).getTime() - Date.now()) / 60000));
        return res.status(429).json({
          error: `Too many failed administrator login attempts. Locked for ${minsLeft} minute(s).`,
        });
      }
    } else if (accountType === 'student') {
      const lock = await db.getLoginLockout(studentLockKey);
      if (lock && lock.lockedUntil) {
        const minsLeft = Math.max(1, Math.ceil((new Date(lock.lockedUntil).getTime() - Date.now()) / 60000));
        return res.status(429).json({
          error: `Too many failed login attempts for ${normalized}. Try again in ${minsLeft} minute(s).`,
        });
      }
    }

    let candidateAdmins = [];
    let candidateStudent = null;

    if (accountType === 'admin' || accountType === 'auto') {
      if (normalizedEmail) {
        const byEmail = await db.findAdminByEmail(normalizedEmail);
        if (byEmail && byEmail.username === normalized) {
          candidateAdmins = [byEmail];
        }
      } else {
        candidateAdmins = await db.findAdminsByUsername(normalized);
      }
    }
    if (accountType === 'student' || accountType === 'auto') {
      candidateStudent = await db.findStudentByRollNumber(normalized);
    }

    let matchedAccount = null;
    let resolvedType = null;

    if (accountType === 'student') {
      if (!candidateStudent) {
        await db.recordFailedLoginAttempt(studentLockKey, { maxAttempts: MAX_ATTEMPTS, lockoutMinutes: LOCKOUT_MINUTES });
        return res.status(401).json({ error: 'Invalid username/roll number or password.' });
      }
      if (!candidateStudent.isActive) {
        return res.status(403).json({ error: 'This account has been deactivated. Contact the college administrator.' });
      }
      const ok = await bcrypt.compare(password, candidateStudent.passwordHash);
      if (!ok) {
        const lockState = await db.recordFailedLoginAttempt(studentLockKey, { maxAttempts: MAX_ATTEMPTS, lockoutMinutes: LOCKOUT_MINUTES });
        if (lockState.lockedUntil) {
          return res.status(429).json({
            error: `Too many failed login attempts. Account login locked for ${LOCKOUT_MINUTES} minutes.`,
          });
        }
        return res.status(401).json({ error: 'Invalid username/roll number or password.' });
      }
      await db.clearLoginLockout(studentLockKey);
      matchedAccount = candidateStudent;
      resolvedType = 'student';
    } else if (accountType === 'admin' || (accountType === 'auto' && candidateAdmins.length > 0 && !candidateStudent)) {
      const recordAdminFailure = async (reason) => {
        const lockState = await db.recordFailedLoginAttempt(adminLockKey, { maxAttempts: MAX_ATTEMPTS, lockoutMinutes: LOCKOUT_MINUTES });
        await db.createAuditLog({
          actorId: 'anonymous',
          actorRole: 'anonymous',
          actorUsername: normalizedEmail ? `${normalized} (${normalizedEmail})` : normalized,
          action: lockState.lockedUntil ? 'ADMIN_LOGIN_LOCKED' : 'ADMIN_LOGIN_FAILED',
          targetType: 'admin',
          targetId: null,
          details: { reason, failedAttempts: lockState.failedAttempts, lockedUntil: lockState.lockedUntil },
          ipAddress: req.ip,
        });
        if (lockState.lockedUntil) {
          return res.status(429).json({
            error: `Too many failed administrator login attempts. Locked for ${LOCKOUT_MINUTES} minutes.`,
          });
        }
        return res.status(401).json({
          error: `Invalid admin username or password. (${MAX_ATTEMPTS - lockState.failedAttempts} attempt(s) remaining before lockout.)`,
        });
      };

      if (candidateAdmins.length === 0) {
        return recordAdminFailure('unknown_admin_or_email');
      }
      const activeAdmins = candidateAdmins.filter((a) => a.isActive);
      if (activeAdmins.length === 0) {
        return res.status(403).json({ error: 'This administrator account has been deactivated.' });
      }
      const passwordMatches = [];
      for (const adminCandidate of activeAdmins) {
        if (await bcrypt.compare(password, adminCandidate.passwordHash)) {
          passwordMatches.push(adminCandidate);
        }
      }
      if (passwordMatches.length === 0) {
        return recordAdminFailure('invalid_password');
      }
      if (passwordMatches.length > 1) {
        return res.status(409).json({
          error: 'Multiple PSGCAS admin accounts share this password. Please enter your Official Email to sign into your individual account.',
          requiresEmail: true,
        });
      }
      await db.clearLoginLockout(adminLockKey);
      await db.clearLoginLockout(`admin_ip:${req.ip || 'unknown'}`);
      matchedAccount = passwordMatches[0];
      resolvedType = 'admin';
    } else if (accountType === 'auto') {
      if (candidateStudent && candidateAdmins.length > 0) {
        return res.status(400).json({ error: 'Please select whether you are logging in as Student or Administrator.' });
      }
      if (!candidateStudent) {
        return res.status(401).json({ error: 'Invalid username/roll number or password.' });
      }
      if (!candidateStudent.isActive) {
        return res.status(403).json({ error: 'This account has been deactivated. Contact the college administrator.' });
      }
      const ok = await bcrypt.compare(password, candidateStudent.passwordHash);
      if (!ok) {
        const lockState = await db.recordFailedLoginAttempt(studentLockKey, { maxAttempts: MAX_ATTEMPTS, lockoutMinutes: LOCKOUT_MINUTES });
        if (lockState.lockedUntil) {
          return res.status(429).json({
            error: `Too many failed login attempts. Account login locked for ${LOCKOUT_MINUTES} minutes.`,
          });
        }
        return res.status(401).json({ error: 'Invalid username/roll number or password.' });
      }
      await db.clearLoginLockout(studentLockKey);
      matchedAccount = candidateStudent;
      resolvedType = 'student';
    }

    const now = new Date().toISOString();
    const depts = await db.listDepartments();
    const deptMap = new Map(depts.map((d) => [d.id, d]));

    if (resolvedType === 'admin') {
      const updated = await db.updateAdmin(matchedAccount.id, { lastLoginAt: now });
      await db.createAuditLog({
        actorId: updated.id,
        actorRole: updated.role,
        actorUsername: `${updated.username} (${updated.email})`,
        action: 'ADMIN_LOGIN',
        targetType: 'admin',
        targetId: updated.id,
        details: { email: updated.email },
        ipAddress: req.ip,
      });
      const token = signAuthToken(updated, 'admin');
      setAuthCookie(res, token);
      return res.json({
        accountType: 'admin',
        user: publicAdmin(updated, deptMap),
      });
    } else {
      const updated = await db.updateStudent(matchedAccount.id, { lastLoginAt: now });
      const token = signAuthToken(updated, 'student');
      setAuthCookie(res, token);
      return res.json({
        accountType: 'student',
        user: publicStudent(updated, deptMap),
      });
    }
  } catch (err) {
    next(err);
  }
});

router.post('/logout', (req, res) => {
  clearAuthCookie(res);
  res.json({ message: 'Logged out successfully.' });
});

router.post('/logout-all', requireAuth, async (req, res, next) => {
  try {
    const db = getDb();
    if (req.user.accountType === 'admin') {
      const admin = await db.findAdminById(req.user.id);
      if (admin) await db.updateAdmin(admin.id, { tokenVersion: admin.tokenVersion + 1 });
    } else {
      const stu = await db.findStudentById(req.user.id);
      if (stu) await db.updateStudent(stu.id, { tokenVersion: stu.tokenVersion + 1 });
    }
    clearAuthCookie(res);
    res.json({ message: 'All active sessions have been revoked.' });
  } catch (err) {
    next(err);
  }
});

router.get('/me', requireAuth, async (req, res, next) => {
  try {
    const db = getDb();
    const depts = await db.listDepartments();
    const deptMap = new Map(depts.map((d) => [d.id, d]));
    const unreadNotifications = await db.countUnreadNotifications(req.user.id, req.user.accountType);

    if (req.user.accountType === 'admin') {
      const admin = await db.findAdminById(req.user.id);
      return res.json({
        accountType: 'admin',
        user: publicAdmin(admin, deptMap),
        unreadNotifications,
      });
    }
    const stu = await db.findStudentById(req.user.id);
    return res.json({
      accountType: 'student',
      user: publicStudent(stu, deptMap),
      unreadNotifications,
    });
  } catch (err) {
    next(err);
  }
});

router.post('/change-password', requireAuth, async (req, res, next) => {
  try {
    const parsed = changePasswordSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid password input' });
    }
    const { currentPassword, newPassword } = parsed.data;
    const db = getDb();

    if (req.user.accountType === 'admin') {
      const admin = await db.findAdminById(req.user.id);
      const ok = await bcrypt.compare(currentPassword, admin.passwordHash);
      if (!ok) return res.status(400).json({ error: 'Current password is incorrect.' });
      const passwordHash = await bcrypt.hash(newPassword, 12);
      const updated = await db.updateAdmin(admin.id, {
        passwordHash,
        tokenVersion: admin.tokenVersion + 1,
      });
      const token = signAuthToken(updated, 'admin');
      setAuthCookie(res, token);
      await db.createAuditLog({
        actorId: admin.id,
        actorRole: admin.role,
        actorUsername: admin.username,
        action: 'PASSWORD_CHANGED',
        targetType: 'admin',
        targetId: admin.id,
        details: {},
        ipAddress: req.ip,
      });
      return res.json({ message: 'Password updated successfully.' });
    }

    const stu = await db.findStudentById(req.user.id);
    const ok = await bcrypt.compare(currentPassword, stu.passwordHash);
    if (!ok) return res.status(400).json({ error: 'Current password is incorrect.' });
    const passwordHash = await bcrypt.hash(newPassword, 12);
    const updated = await db.updateStudent(stu.id, {
      passwordHash,
      tokenVersion: stu.tokenVersion + 1,
    });
    const token = signAuthToken(updated, 'student');
    setAuthCookie(res, token);
    return res.json({ message: 'Password updated successfully.' });
  } catch (err) {
    next(err);
  }
});

router.post('/forgot-password', authLimiter, async (req, res, next) => {
  try {
    const identifier = String(req.body?.identifier || '').trim();
    if (!identifier) {
      return res.status(400).json({ error: 'Please enter your Roll Number / Username or registered Email.' });
    }

    if (!isEmailConfigured()) {
      return res.status(503).json({
        error: 'Automated email reset is not configured on this server (SMTP settings missing). Please contact the PSG CAS Administrator to reset your password.',
      });
    }

    const db = getDb();
    const upper = identifier.toUpperCase();
    const lower = identifier.toLowerCase();

    let account = await db.findStudentByRollNumber(upper);
    let role = 'student';
    if (!account) {
      account = await db.findStudentByEmail(lower);
      role = 'student';
    }
    if (!account) {
      account = await db.findAdminByUsername(upper);
      role = 'admin';
    }
    if (!account) {
      account = await db.findAdminByEmail(lower);
      role = 'admin';
    }

    if (account && account.isActive) {
      const rawToken = crypto.randomBytes(32).toString('hex');
      const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
      const expiresAt = new Date(Date.now() + 30 * 60 * 1000).toISOString();
      await db.createPasswordResetToken({
        accountId: account.id,
        accountRole: role,
        tokenHash,
        expiresAt,
      });

      const resetUrl = `${env.clientOrigin}/reset-password?token=${rawToken}`;
      await sendNotificationEmail({
        to: account.email,
        subject: '[Voice of Campus - PSG CAS] Password Reset Request',
        text: `Use this link within 30 minutes to reset your Voice of Campus password:\n\n${resetUrl}\n\nIf you did not request this, ignore this message.`,
      });
    }

    res.json({
      message: 'If a matching active account exists, a password reset link has been sent to the registered email address.',
    });
  } catch (err) {
    next(err);
  }
});

router.post('/reset-password', authLimiter, async (req, res, next) => {
  try {
    const schema = z.object({
      token: z.string().min(10),
      newPassword: z.string().min(8, 'Password must be at least 8 characters').max(128),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid reset request' });
    }

    const tokenHash = crypto.createHash('sha256').update(parsed.data.token).digest('hex');
    const db = getDb();
    const record = await db.findValidPasswordResetToken(tokenHash);
    if (!record) {
      return res.status(400).json({ error: 'Reset token is invalid or has expired.' });
    }

    const passwordHash = await bcrypt.hash(parsed.data.newPassword, 12);
    if (record.accountRole === 'admin') {
      const admin = await db.findAdminById(record.accountId);
      if (!admin) return res.status(400).json({ error: 'Account not found.' });
      await db.updateAdmin(admin.id, { passwordHash, tokenVersion: admin.tokenVersion + 1 });
    } else {
      const stu = await db.findStudentById(record.accountId);
      if (!stu) return res.status(400).json({ error: 'Account not found.' });
      await db.updateStudent(stu.id, { passwordHash, tokenVersion: stu.tokenVersion + 1 });
    }

    await db.markPasswordResetTokenUsed(record.id);
    res.json({ message: 'Password has been reset successfully. You may now log in.' });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
