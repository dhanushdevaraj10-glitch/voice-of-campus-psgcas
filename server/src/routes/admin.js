const express = require('express');
const bcrypt = require('bcryptjs');
const { z } = require('zod');
const { getDb } = require('../db');
const { requireAuth, requireAdmin } = require('../middleware/auth');
const { COMPLAINT_STATUSES, FEEDBACK_STATUSES } = require('../constants/domain');
const { formatComplaint, formatFeedback, publicStudent, publicAdmin } = require('../utils/sanitize');
const { notifyRecipient } = require('../services/notificationService');
const env = require('../config/env');
const cache = require('../services/cacheService');
const monitoring = require('../services/monitoringService');
const { getRealtimeStats } = require('../services/realtimeService');

const router = express.Router();
router.use(requireAuth, requireAdmin);

async function loadDeptAndStudentMaps(db) {
  const [depts, students] = await Promise.all([db.listDepartments(), db.listStudents()]);
  return {
    deptMap: new Map(depts.map((d) => [d.id, d])),
    studentMap: new Map(students.map((s) => [s.id, s])),
  };
}

router.get('/stats', async (_req, res, next) => {
  try {
    const db = getDb();
    const [complaints, feedback, students, departments, admins] = await Promise.all([
      db.listComplaints(),
      db.listFeedback(),
      db.listStudents(),
      db.listDepartments(),
      db.listAdmins(),
    ]);

    const byStatus = {};
    for (const s of COMPLAINT_STATUSES) byStatus[s] = 0;
    const byCategory = {};
    const byDepartment = {};
    let anonymousComplaints = 0;

    const deptMap = new Map(departments.map((d) => [d.id, d]));

    for (const c of complaints) {
      byStatus[c.status] = (byStatus[c.status] || 0) + 1;
      byCategory[c.category] = (byCategory[c.category] || 0) + 1;
      const targetDeptId = c.assignedDepartmentId || c.departmentId;
      const deptName = deptMap.get(targetDeptId)?.name || 'Unassigned';
      byDepartment[deptName] = (byDepartment[deptName] || 0) + 1;
      if (c.isAnonymous) anonymousComplaints += 1;
    }

    const feedbackByStatus = {};
    for (const fs of FEEDBACK_STATUSES) feedbackByStatus[fs] = 0;
    for (const f of feedback) {
      feedbackByStatus[f.status] = (feedbackByStatus[f.status] || 0) + 1;
    }

    res.json({
      totals: {
        complaints: complaints.length,
        openComplaints: complaints.filter((c) => !['Resolved', 'Closed', 'Rejected'].includes(c.status)).length,
        resolvedComplaints: (byStatus['Resolved'] || 0) + (byStatus['Closed'] || 0),
        anonymousComplaints,
        feedback: feedback.length,
        students: students.length,
        departments: departments.filter((d) => d.isActive).length,
        admins: admins.filter((a) => a.isActive).length,
      },
      byStatus,
      byCategory,
      byDepartment,
      feedbackByStatus,
    });
  } catch (err) {
    next(err);
  }
});

router.get('/complaints', async (req, res, next) => {
  try {
    const db = getDb();
    const { status, category, departmentId, anonymous, search, fromDate, toDate } = req.query;
    const isAnonymous = anonymous === 'true' ? true : anonymous === 'false' ? false : undefined;

    const complaints = await db.listComplaints({
      status: status ? String(status) : undefined,
      category: category ? String(category) : undefined,
      departmentId: departmentId ? String(departmentId) : undefined,
      isAnonymous,
      search: search ? String(search) : undefined,
      fromDate: fromDate ? String(fromDate) : undefined,
      toDate: toDate ? String(toDate) : undefined,
    });

    const { deptMap, studentMap } = await loadDeptAndStudentMaps(db);
    res.json({
      complaints: complaints.map((c) => formatComplaint(c, { viewerRole: 'admin', deptMap, studentMap })),
    });
  } catch (err) {
    next(err);
  }
});

router.patch('/complaints/:id/assign', async (req, res, next) => {
  try {
    const schema = z.object({
      departmentId: z.string().trim().min(1, 'Target department is required'),
      note: z.string().trim().max(1000).optional().default(''),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid assignment data' });
    }

    const db = getDb();
    const complaint = await db.findComplaintById(req.params.id);
    if (!complaint) return res.status(404).json({ error: 'Complaint not found.' });

    const dept = await db.findDepartmentById(parsed.data.departmentId);
    if (!dept || !dept.isActive) return res.status(400).json({ error: 'Selected department does not exist or is inactive.' });

    const fromStatus = complaint.status;
    const nextStatus = ['Submitted', 'Under Review', 'Reopened'].includes(fromStatus) ? 'Assigned' : fromStatus;

    const updated = await db.updateComplaint(complaint.id, {
      assignedDepartmentId: dept.id,
      status: nextStatus,
    });

    await db.addComplaintStatusHistory({
      complaintId: complaint.id,
      fromStatus,
      toStatus: nextStatus,
      note: parsed.data.note || `Assigned to ${dept.name} (${dept.code}).`,
      changedById: req.user.id,
      changedByRole: 'admin',
      changedByName: `${req.user.fullName} (${req.user.username})`,
    });

    await db.createAuditLog({
      actorId: req.user.id,
      actorRole: req.user.role,
      actorUsername: req.user.username,
      action: 'COMPLAINT_ASSIGNED',
      targetType: 'complaint',
      targetId: complaint.id,
      details: { complaintCode: complaint.complaintCode, assignedDepartmentId: dept.id, assignedDepartmentName: dept.name },
      ipAddress: req.ip,
    });

    const stu = await db.findStudentById(complaint.studentId);
    if (stu) {
      await notifyRecipient({
        recipientId: stu.id,
        recipientRole: 'student',
        recipientEmail: stu.email,
        type: 'DEPARTMENT_ASSIGNED',
        title: `Complaint ${complaint.complaintCode} Assigned`,
        message: `Your complaint "${complaint.title}" has been assigned to ${dept.name}.`,
        relatedEntityType: 'complaint',
        relatedEntityId: complaint.id,
      });
    }

    const { deptMap, studentMap } = await loadDeptAndStudentMaps(db);
    const [history, responses] = await Promise.all([
      db.listComplaintStatusHistory(complaint.id),
      db.listResponses(complaint.id, { includeInternal: true }),
    ]);

    res.json({
      message: `Complaint assigned to ${dept.name}.`,
      complaint: formatComplaint(updated, { viewerRole: 'admin', deptMap, studentMap, history, responses }),
    });
  } catch (err) {
    next(err);
  }
});

router.patch('/complaints/:id/status', async (req, res, next) => {
  try {
    const schema = z.object({
      status: z.enum(COMPLAINT_STATUSES),
      note: z.string().trim().max(2000).optional().default(''),
      resolutionDetails: z.string().trim().max(3000).optional(),
      rejectionReason: z.string().trim().max(2000).optional(),
      assignedDepartmentId: z.string().trim().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid status update' });
    }

    const { status, note, resolutionDetails, rejectionReason, assignedDepartmentId } = parsed.data;
    if (status === 'Rejected' && (!rejectionReason || rejectionReason.trim().length < 5)) {
      return res.status(400).json({ error: 'A rejection reason (at least 5 characters) is required when rejecting a complaint.' });
    }
    if (status === 'Resolved' && (!resolutionDetails || resolutionDetails.trim().length < 5)) {
      return res.status(400).json({ error: 'Please provide resolution details (at least 5 characters) when resolving a complaint.' });
    }

    const db = getDb();
    const complaint = await db.findComplaintById(req.params.id);
    if (!complaint) return res.status(404).json({ error: 'Complaint not found.' });

    if (assignedDepartmentId) {
      const dept = await db.findDepartmentById(assignedDepartmentId);
      if (!dept || !dept.isActive) return res.status(400).json({ error: 'Invalid assigned department.' });
    }

    const fromStatus = complaint.status;
    const updated = await db.updateComplaint(complaint.id, {
      status,
      assignedDepartmentId: assignedDepartmentId !== undefined ? assignedDepartmentId || null : complaint.assignedDepartmentId,
      resolutionDetails: resolutionDetails !== undefined ? resolutionDetails : complaint.resolutionDetails,
      rejectionReason: status === 'Rejected' ? rejectionReason : complaint.rejectionReason,
    });

    const historyNote =
      note ||
      (status === 'Rejected'
        ? `Rejected: ${rejectionReason}`
        : status === 'Resolved'
          ? `Resolved: ${resolutionDetails}`
          : `Status updated to ${status}`);

    await db.addComplaintStatusHistory({
      complaintId: complaint.id,
      fromStatus,
      toStatus: status,
      note: historyNote,
      changedById: req.user.id,
      changedByRole: 'admin',
      changedByName: `${req.user.fullName} (${req.user.username})`,
    });

    await db.createAuditLog({
      actorId: req.user.id,
      actorRole: req.user.role,
      actorUsername: req.user.username,
      action: 'COMPLAINT_STATUS_UPDATED',
      targetType: 'complaint',
      targetId: complaint.id,
      details: { complaintCode: complaint.complaintCode, fromStatus, toStatus: status, note: historyNote },
      ipAddress: req.ip,
    });

    const stu = await db.findStudentById(complaint.studentId);
    if (stu) {
      await notifyRecipient({
        recipientId: stu.id,
        recipientRole: 'student',
        recipientEmail: stu.email,
        type: status === 'Resolved' ? 'COMPLAINT_RESOLVED' : status === 'Under Review' ? 'COMPLAINT_REVIEWED' : 'STATUS_CHANGED',
        title: `Complaint ${complaint.complaintCode}: ${status}`,
        message: `Your complaint "${complaint.title}" status changed from ${fromStatus} to ${status}. ${historyNote}`,
        relatedEntityType: 'complaint',
        relatedEntityId: complaint.id,
      });
    }

    const { deptMap, studentMap } = await loadDeptAndStudentMaps(db);
    const [history, responses] = await Promise.all([
      db.listComplaintStatusHistory(complaint.id),
      db.listResponses(complaint.id, { includeInternal: true }),
    ]);

    res.json({
      message: `Complaint status updated to ${status}.`,
      complaint: formatComplaint(updated, { viewerRole: 'admin', deptMap, studentMap, history, responses }),
    });
  } catch (err) {
    next(err);
  }
});

// Admin Feedback management
router.get('/feedback', async (req, res, next) => {
  try {
    const db = getDb();
    const { category, status, anonymous, search } = req.query;
    const isAnonymous = anonymous === 'true' ? true : anonymous === 'false' ? false : undefined;

    const items = await db.listFeedback({
      category: category ? String(category) : undefined,
      status: status ? String(status) : undefined,
      isAnonymous,
      search: search ? String(search) : undefined,
    });

    const { deptMap, studentMap } = await loadDeptAndStudentMaps(db);

    const forms = await db.listFeedbackForms();
    const formResponses = [];
    const searchQ = search ? String(search).trim().toLowerCase() : '';

    for (const form of forms) {
      if (category && form.category !== String(category)) continue;
      const responses = await db.listFeedbackFormResponses(form.id);
      for (const r of responses) {
        if (isAnonymous === true) continue;

        const stu = studentMap.get(r.studentId);
        const stuDept = stu ? deptMap.get(stu.departmentId) : null;
        const submittedBy = stu
          ? {
              id: stu.id,
              isAnonymous: false,
              rollNumber: stu.rollNumber,
              fullName: stu.fullName,
              email: stu.email,
              departmentName: stuDept ? stuDept.name : '',
            }
          : { isAnonymous: false, rollNumber: 'Unknown', fullName: 'Unknown Student' };

        const answerItems = (form.questions || []).map((q) => ({
          id: q.id,
          label: q.label,
          type: q.type,
          value: r.answers?.[q.id],
        }));

        if (searchQ) {
          const haystack = [
            form.formCode,
            form.title,
            form.category,
            submittedBy.rollNumber,
            submittedBy.fullName,
            ...answerItems.map((a) => (Array.isArray(a.value) ? a.value.join(' ') : String(a.value || ''))),
          ]
            .join(' ')
            .toLowerCase();
          if (!haystack.includes(searchQ)) continue;
        }

        formResponses.push({
          id: r.id,
          formId: form.id,
          formCode: form.formCode,
          formTitle: form.title,
          category: form.category,
          isAnonymous: false,
          submittedBy,
          answers: answerItems,
          createdAt: r.createdAt,
        });
      }
    }

    formResponses.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    res.json({
      feedback: items.map((f) => formatFeedback(f, { viewerRole: 'admin', deptMap, studentMap })),
      formResponses,
    });
  } catch (err) {
    next(err);
  }
});

router.patch('/feedback/:id', async (req, res, next) => {
  try {
    const schema = z.object({
      status: z.enum(FEEDBACK_STATUSES),
      adminReply: z.string().trim().max(3000).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid feedback update' });
    }

    const db = getDb();
    const existing = await db.findFeedbackById(req.params.id);
    if (!existing) return res.status(404).json({ error: 'Feedback not found.' });

    const hasReply = parsed.data.adminReply && parsed.data.adminReply.trim().length > 0;
    const updated = await db.updateFeedback(existing.id, {
      status: parsed.data.status,
      adminReply: hasReply ? parsed.data.adminReply.trim() : existing.adminReply,
      repliedByAdminId: hasReply ? req.user.id : existing.repliedByAdminId,
      repliedByAdminName: hasReply ? `${req.user.fullName} (${req.user.username})` : existing.repliedByAdminName,
      repliedAt: hasReply ? new Date().toISOString() : existing.repliedAt,
    });

    await db.createAuditLog({
      actorId: req.user.id,
      actorRole: req.user.role,
      actorUsername: req.user.username,
      action: 'FEEDBACK_UPDATED',
      targetType: 'feedback',
      targetId: existing.id,
      details: { feedbackCode: existing.feedbackCode, status: parsed.data.status, hasReply },
      ipAddress: req.ip,
    });

    const stu = await db.findStudentById(existing.studentId);
    if (stu) {
      await notifyRecipient({
        recipientId: stu.id,
        recipientRole: 'student',
        recipientEmail: stu.email,
        type: 'FEEDBACK_REVIEWED',
        title: `Feedback ${existing.feedbackCode} ${parsed.data.status}`,
        message: hasReply
          ? `An administrator responded to your feedback "${existing.title}": ${parsed.data.adminReply.trim()}`
          : `Your feedback "${existing.title}" has been marked as ${parsed.data.status}.`,
        relatedEntityType: 'feedback',
        relatedEntityId: existing.id,
      });
    }

    const { deptMap, studentMap } = await loadDeptAndStudentMaps(db);
    res.json({
      message: 'Feedback updated successfully.',
      feedback: formatFeedback(updated, { viewerRole: 'admin', deptMap, studentMap }),
    });
  } catch (err) {
    next(err);
  }
});

// Departments management
router.get('/departments', async (_req, res, next) => {
  try {
    const db = getDb();
    res.json({ departments: await db.listDepartments() });
  } catch (err) {
    next(err);
  }
});

router.post('/departments', async (req, res, next) => {
  try {
    const schema = z.object({
      code: z.string().trim().min(2).max(15).regex(/^[A-Za-z0-9_]+$/),
      name: z.string().trim().min(2).max(120),
      category: z.enum(['Academic', 'Administrative', 'Facility']).default('Academic'),
      headName: z.string().trim().max(100).optional().default(''),
      email: z.string().trim().email().optional().or(z.literal('')).default(''),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid department' });

    const db = getDb();
    if (await db.findDepartmentByCode(parsed.data.code)) {
      return res.status(409).json({ error: 'Department code already exists.' });
    }
    const created = await db.createDepartment(parsed.data);
    cache.del('departments:active');
    await db.createAuditLog({
      actorId: req.user.id,
      actorRole: req.user.role,
      actorUsername: req.user.username,
      action: 'DEPARTMENT_CREATED',
      targetType: 'department',
      targetId: created.id,
      details: { code: created.code, name: created.name },
      ipAddress: req.ip,
    });
    res.status(201).json({ department: created });
  } catch (err) {
    next(err);
  }
});

router.patch('/departments/:id', async (req, res, next) => {
  try {
    const schema = z.object({
      name: z.string().trim().min(2).max(120).optional(),
      category: z.enum(['Academic', 'Administrative', 'Facility']).optional(),
      headName: z.string().trim().max(100).optional(),
      email: z.string().trim().email().optional().or(z.literal('')),
      isActive: z.boolean().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid update' });
    const db = getDb();
    const updated = await db.updateDepartment(req.params.id, parsed.data);
    if (!updated) return res.status(404).json({ error: 'Department not found.' });
    cache.del('departments:active');
    res.json({ department: updated });
  } catch (err) {
    next(err);
  }
});

// Students management
router.get('/students', async (req, res, next) => {
  try {
    const db = getDb();
    const students = await db.listStudents({ search: req.query.search ? String(req.query.search) : '' });
    const depts = await db.listDepartments();
    const deptMap = new Map(depts.map((d) => [d.id, d]));
    res.json({ students: students.map((s) => publicStudent(s, deptMap)) });
  } catch (err) {
    next(err);
  }
});

router.patch('/students/:id/status', async (req, res, next) => {
  try {
    const schema = z.object({ isActive: z.boolean() });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'isActive boolean required.' });
    const db = getDb();
    const stu = await db.findStudentById(req.params.id);
    if (!stu) return res.status(404).json({ error: 'Student not found.' });
    const updated = await db.updateStudent(stu.id, {
      isActive: parsed.data.isActive,
      tokenVersion: parsed.data.isActive ? stu.tokenVersion : stu.tokenVersion + 1,
    });
    await db.createAuditLog({
      actorId: req.user.id,
      actorRole: req.user.role,
      actorUsername: req.user.username,
      action: parsed.data.isActive ? 'STUDENT_ACTIVATED' : 'STUDENT_DEACTIVATED',
      targetType: 'student',
      targetId: stu.id,
      details: { rollNumber: stu.rollNumber },
      ipAddress: req.ip,
    });
    const depts = await db.listDepartments();
    res.json({ student: publicStudent(updated, new Map(depts.map((d) => [d.id, d]))) });
  } catch (err) {
    next(err);
  }
});

router.post('/students/:id/reset-password', async (req, res, next) => {
  try {
    const schema = z.object({ newPassword: z.string().min(8, 'Minimum 8 characters required').max(128) });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message });
    const db = getDb();
    const stu = await db.findStudentById(req.params.id);
    if (!stu) return res.status(404).json({ error: 'Student not found.' });
    const passwordHash = await bcrypt.hash(parsed.data.newPassword, 12);
    await db.updateStudent(stu.id, { passwordHash, tokenVersion: stu.tokenVersion + 1 });
    await db.createAuditLog({
      actorId: req.user.id,
      actorRole: req.user.role,
      actorUsername: req.user.username,
      action: 'ADMIN_RESET_STUDENT_PASSWORD',
      targetType: 'student',
      targetId: stu.id,
      details: { rollNumber: stu.rollNumber },
      ipAddress: req.ip,
    });
    res.json({ message: `Password reset successfully for ${stu.rollNumber}.` });
  } catch (err) {
    next(err);
  }
});

// Admin accounts management (creating new admins requires super_admin or admin)
router.get('/admins', async (_req, res, next) => {
  try {
    const db = getDb();
    const [admins, depts] = await Promise.all([db.listAdmins(), db.listDepartments()]);
    const deptMap = new Map(depts.map((d) => [d.id, d]));
    res.json({ admins: admins.map((a) => publicAdmin(a, deptMap)) });
  } catch (err) {
    next(err);
  }
});

router.post('/admins', async (req, res, next) => {
  try {
    if (!['super_admin', 'admin'].includes(req.user.role)) {
      return res.status(403).json({ error: 'You do not have permission to create administrator accounts.' });
    }

    const schema = z.object({
      username: z.string().trim().optional().default('PSGCAS'),
      fullName: z.string().trim().min(2).max(100),
      email: z.string().trim().email(),
      designation: z.string().trim().min(2).max(80).default('Administrator'),
      departmentId: z.string().trim().optional().nullable(),
      role: z.enum(['super_admin', 'admin', 'department_admin']).default('admin'),
      password: z.string().min(8).max(128),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid admin data' });

    const data = parsed.data;
    if (data.role === 'super_admin' && req.user.role !== 'super_admin') {
      return res.status(403).json({ error: 'Only a Super Administrator can create another Super Administrator.' });
    }

    const db = getDb();
    const username = 'PSGCAS';
    const email = data.email.toLowerCase();

    if (await db.findAdminByEmail(email)) {
      return res.status(409).json({ error: 'An admin with this email already exists.' });
    }

    const passwordHash = await bcrypt.hash(data.password, 12);
    const created = await db.createAdmin({
      username,
      fullName: data.fullName,
      email,
      designation: data.designation,
      departmentId: data.departmentId || null,
      role: data.role,
      passwordHash,
      createdByAdminId: req.user.id,
    });

    await db.createAuditLog({
      actorId: req.user.id,
      actorRole: req.user.role,
      actorUsername: `${req.user.username} (${req.user.email})`,
      action: 'ADMIN_CREATED',
      targetType: 'admin',
      targetId: created.id,
      details: { createdUsername: created.username, createdEmail: created.email, role: created.role },
      ipAddress: req.ip,
    });

    const depts = await db.listDepartments();
    res.status(201).json({
      message: `Administrator account ${created.username} created.`,
      admin: publicAdmin(created, new Map(depts.map((d) => [d.id, d]))),
    });
  } catch (err) {
    next(err);
  }
});

router.patch('/admins/:id', async (req, res, next) => {
  try {
    if (req.user.role !== 'super_admin') {
      return res.status(403).json({ error: 'Only a Super Administrator can modify administrator accounts.' });
    }
    const schema = z.object({
      isActive: z.boolean().optional(),
      designation: z.string().trim().min(2).max(80).optional(),
      role: z.enum(['super_admin', 'admin', 'department_admin']).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message });

    const db = getDb();
    const target = await db.findAdminById(req.params.id);
    if (!target) return res.status(404).json({ error: 'Administrator not found.' });
    if (target.id === req.user.id && parsed.data.isActive === false) {
      return res.status(400).json({ error: 'You cannot deactivate your own active administrator account.' });
    }

    const updated = await db.updateAdmin(target.id, {
      ...parsed.data,
      tokenVersion: parsed.data.isActive === false ? target.tokenVersion + 1 : target.tokenVersion,
    });

    await db.createAuditLog({
      actorId: req.user.id,
      actorRole: req.user.role,
      actorUsername: req.user.username,
      action: 'ADMIN_UPDATED',
      targetType: 'admin',
      targetId: target.id,
      details: parsed.data,
      ipAddress: req.ip,
    });

    const depts = await db.listDepartments();
    res.json({ admin: publicAdmin(updated, new Map(depts.map((d) => [d.id, d]))) });
  } catch (err) {
    next(err);
  }
});

router.get('/audit-logs', async (req, res, next) => {
  try {
    const db = getDb();
    const limit = Math.min(Number(req.query.limit) || 100, 300);
    const logs = await db.listAuditLogs({
      action: req.query.action ? String(req.query.action) : undefined,
      limit,
    });
    res.json({ logs });
  } catch (err) {
    next(err);
  }
});

router.get('/monitoring', (_req, res) => {
  res.json({
    dbDriver: env.dbDriver,
    monitoring: monitoring.getSnapshot(),
    cache: cache.stats(),
    realtime: getRealtimeStats(),
  });
});

// Admin Notifications: Send to all students, department students, or specific student(s)
router.post('/notifications/send', async (req, res, next) => {
  try {
    const schema = z.object({
      targetType: z.enum(['all_students', 'department_students', 'specific_students']),
      departmentId: z.string().trim().optional(),
      studentIds: z.array(z.string().trim()).optional(),
      title: z.string().trim().min(3, 'Title must be at least 3 characters').max(150),
      message: z.string().trim().min(5, 'Message must be at least 5 characters').max(2000),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid notification request' });
    }

    const { targetType, departmentId, studentIds, title, message } = parsed.data;
    const db = getDb();
    const allStudents = await db.listStudents();
    const activeStudents = allStudents.filter((s) => s.isActive);

    let recipients = [];
    let targetSummary = '';

    if (targetType === 'all_students') {
      recipients = activeStudents;
      targetSummary = 'All Active Students';
    } else if (targetType === 'department_students') {
      if (!departmentId) {
        return res.status(400).json({ error: 'Please select a target department.' });
      }
      const dept = await db.findDepartmentById(departmentId);
      if (!dept) {
        return res.status(404).json({ error: 'Selected department not found.' });
      }
      recipients = activeStudents.filter((s) => s.departmentId === dept.id);
      targetSummary = `Department: ${dept.name} (${dept.code})`;
    } else if (targetType === 'specific_students') {
      if (!studentIds || studentIds.length === 0) {
        return res.status(400).json({ error: 'Please select at least one student.' });
      }
      const idSet = new Set(studentIds);
      recipients = activeStudents.filter((s) => idSet.has(s.id) || idSet.has(s.rollNumber));
      targetSummary = recipients.map((s) => s.rollNumber).join(', ');
    }

    if (recipients.length === 0) {
      return res.status(400).json({ error: 'No active student accounts matched the selected target.' });
    }

    const roleLabel =
      req.user.role === 'super_admin'
        ? 'Super Admin'
        : req.user.role === 'department_admin'
          ? 'Department Admin'
          : 'Admin';

    for (const student of recipients) {
      await notifyRecipient({
        recipientId: student.id,
        recipientRole: 'student',
        recipientEmail: student.email,
        type: 'ADMIN_ANNOUNCEMENT',
        title,
        message,
        relatedEntityType: 'system',
        relatedEntityId: null,
      });
    }

    await db.createAuditLog({
      actorId: req.user.id,
      actorRole: req.user.role,
      actorUsername: `${req.user.username} (${req.user.email})`,
      action: 'ADMIN_NOTIFICATION_SENT',
      targetType: 'notification',
      targetId: null,
      details: {
        targetType,
        targetSummary,
        recipientCount: recipients.length,
        title,
        message,
        sentByName: req.user.fullName,
        sentByRole: roleLabel,
      },
      ipAddress: req.ip,
    });

    res.status(201).json({
      message: `Notification sent successfully to ${recipients.length} student(s).`,
      recipientCount: recipients.length,
      targetSummary,
    });
  } catch (err) {
    next(err);
  }
});

router.get('/notifications/sent', async (req, res, next) => {
  try {
    const db = getDb();
    const limit = Math.min(Number(req.query.limit) || 50, 200);
    const logs = await db.listAuditLogs({ action: 'ADMIN_NOTIFICATION_SENT', limit });
    res.json({ sentNotifications: logs });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
