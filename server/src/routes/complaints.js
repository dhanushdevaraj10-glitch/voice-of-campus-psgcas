const express = require('express');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const { z } = require('zod');
const rateLimit = require('express-rate-limit');
const { getDb } = require('../db');
const env = require('../config/env');
const { requireAuth, requireStudent } = require('../middleware/auth');
const { uploadAttachment } = require('../middleware/upload');
const { COMPLAINT_CATEGORIES, COMPLAINT_STATUSES, FEEDBACK_CATEGORIES, FEEDBACK_STATUSES } = require('../constants/domain');
const { formatComplaint } = require('../utils/sanitize');
const { notifyRecipient, notifyAllAdmins } = require('../services/notificationService');
const { getIdempotentReplay, saveIdempotentResponse } = require('../services/idempotencyService');
const { saveAttachment, readAttachment, deleteAttachment } = require('../services/attachmentService');

const router = express.Router();

const submissionLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Submission rate limit reached. Please wait a few minutes.' },
});

const createComplaintSchema = z.object({
  title: z.string().trim().min(5, 'Title must be at least 5 characters').max(150),
  description: z.string().trim().min(15, 'Description must be at least 15 characters').max(5000),
  category: z.enum(COMPLAINT_CATEGORIES, { errorMap: () => ({ message: 'Select a valid complaint category' }) }),
  departmentId: z.string().trim().min(1, 'Department is required'),
  location: z.string().trim().min(2, 'Location is required').max(150),
  isAnonymous: z
    .union([z.boolean(), z.string()])
    .transform((v) => v === true || v === 'true' || v === '1' || v === 'on')
    .default(false),
});

router.get('/meta', (_req, res) => {
  res.json({
    complaintStatuses: COMPLAINT_STATUSES,
    complaintCategories: COMPLAINT_CATEGORIES,
    feedbackCategories: FEEDBACK_CATEGORIES,
    feedbackStatuses: FEEDBACK_STATUSES,
  });
});

router.post('/', requireAuth, requireStudent, submissionLimiter, (req, res, next) => {
  uploadAttachment.single('attachment')(req, res, async (uploadErr) => {
    if (uploadErr) {
      return res.status(400).json({ error: uploadErr.message || 'File upload failed.' });
    }

    let storedAttachmentName = null;
    try {
      const idem = getIdempotentReplay(req);
      if (idem?.hit) {
        await deleteAttachment(null, req.file?.path);
        res.setHeader('X-Idempotent-Replay', 'true');
        return res.status(idem.hit.statusCode).json(idem.hit.body);
      }

      const parsed = createComplaintSchema.safeParse(req.body);
      if (!parsed.success) {
        await deleteAttachment(null, req.file?.path);
        return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid complaint data' });
      }

      const db = getDb();
      const data = parsed.data;
      const dept = await db.findDepartmentById(data.departmentId);
      if (!dept || !dept.isActive) {
        await deleteAttachment(null, req.file?.path);
        return res.status(400).json({ error: 'Selected department does not exist or is inactive.' });
      }

      if (req.file) {
        storedAttachmentName = await saveAttachment(req.file);
      }

      const year = new Date().getFullYear();
      const complaint = await db.runInTransaction(async () => {
        const seq = await db.nextSequence(`complaint_${year}`);
        const complaintCode = `VOC-${year}-${String(seq).padStart(4, '0')}`;

        const created = await db.createComplaint({
          complaintCode,
          studentId: req.user.id,
          isAnonymous: true,
          title: data.title,
          description: data.description,
          category: data.category,
          departmentId: dept.id,
          assignedDepartmentId: null,
          location: data.location,
          status: 'Submitted',
          attachmentId: req.file ? crypto.randomUUID() : null,
          attachmentStoredName: storedAttachmentName,
          attachmentOriginalName: req.file ? req.file.originalname : null,
          attachmentMimeType: req.file ? req.file.mimetype : null,
          attachmentSize: req.file ? req.file.size : 0,
        });

        await db.addComplaintStatusHistory({
          complaintId: created.id,
          fromStatus: null,
          toStatus: 'Submitted',
          note: 'Complaint submitted by student.',
          changedById: req.user.id,
          changedByRole: 'student',
          changedByName: 'Anonymous Student',
        });

        return created;
      });
      const complaintCode = complaint.complaintCode;

      await notifyRecipient({
        recipientId: req.user.id,
        recipientRole: 'student',
        recipientEmail: req.user.email,
        type: 'COMPLAINT_SUBMITTED',
        title: `Complaint ${complaintCode} Submitted`,
        message: `Your complaint "${complaint.title}" has been recorded and queued for review.`,
        relatedEntityType: 'complaint',
        relatedEntityId: complaint.id,
      });

      await notifyAllAdmins({
        type: 'NEW_COMPLAINT',
        title: `New Complaint ${complaintCode}`,
        message: `Anonymous student submitted "${complaint.title}" under ${complaint.category} (${dept.name}).`,
        relatedEntityType: 'complaint',
        relatedEntityId: complaint.id,
      });

      const depts = await db.listDepartments();
      const deptMap = new Map(depts.map((d) => [d.id, d]));
      const stu = await db.findStudentById(req.user.id);
      const studentMap = new Map([[stu.id, stu]]);
      const history = await db.listComplaintStatusHistory(complaint.id);

      const responseBody = {
        message: `Complaint ${complaintCode} submitted successfully.`,
        complaint: formatComplaint(complaint, {
          viewerRole: 'student',
          deptMap,
          studentMap,
          history,
          responses: [],
        }),
      };
      if (idem?.scopedKey) saveIdempotentResponse(idem.scopedKey, 201, responseBody);
      res.status(201).json(responseBody);
    } catch (err) {
      await deleteAttachment(storedAttachmentName, req.file?.path);
      next(err);
    }
  });
});

router.get('/my', requireAuth, requireStudent, async (req, res, next) => {
  try {
    const db = getDb();
    const { status, category, search } = req.query;
    const complaints = await db.listComplaints({
      studentId: req.user.id,
      status: status ? String(status) : undefined,
      category: category ? String(category) : undefined,
      search: search ? String(search) : undefined,
    });

    const depts = await db.listDepartments();
    const deptMap = new Map(depts.map((d) => [d.id, d]));
    const stu = await db.findStudentById(req.user.id);
    const studentMap = new Map([[stu.id, stu]]);

    res.json({
      complaints: complaints.map((c) => formatComplaint(c, { viewerRole: 'student', deptMap, studentMap })),
    });
  } catch (err) {
    next(err);
  }
});

router.get('/:id', requireAuth, async (req, res, next) => {
  try {
    const db = getDb();
    const complaint = await db.findComplaintById(req.params.id);
    if (!complaint) {
      return res.status(404).json({ error: 'Complaint not found.' });
    }

    if (req.user.accountType === 'student' && complaint.studentId !== req.user.id) {
      return res.status(403).json({ error: 'You do not have permission to view this complaint.' });
    }

    const depts = await db.listDepartments();
    const deptMap = new Map(depts.map((d) => [d.id, d]));
    const stu = req.user.accountType === 'student'
      ? await db.findStudentById(complaint.studentId)
      : null;
    const studentMap = stu ? new Map([[stu.id, stu]]) : new Map();

    const includeInternal = req.user.accountType === 'admin';
    const [history, responses] = await Promise.all([
      db.listComplaintStatusHistory(complaint.id),
      db.listResponses(complaint.id, { includeInternal }),
    ]);

    res.json({
      complaint: formatComplaint(complaint, {
        viewerRole: req.user.accountType,
        deptMap,
        studentMap,
        history,
        responses,
      }),
    });
  } catch (err) {
    next(err);
  }
});

router.get('/:id/attachment', requireAuth, async (req, res, next) => {
  try {
    const db = getDb();
    const complaint = await db.findComplaintById(req.params.id);
    if (!complaint || !complaint.attachmentStoredName) {
      return res.status(404).json({ error: 'Attachment not found.' });
    }

    if (req.user.accountType === 'student' && complaint.studentId !== req.user.id) {
      return res.status(403).json({ error: 'Access denied to this attachment.' });
    }

    const safeFileName = path.basename(complaint.attachmentStoredName);
    const stored = await readAttachment(safeFileName);
    if (!stored) {
      return res.status(404).json({ error: 'Attachment file is missing from storage.' });
    }

    res.setHeader('Content-Type', complaint.attachmentMimeType || 'application/octet-stream');
    res.setHeader(
      'Content-Disposition',
      `inline; filename="${encodeURIComponent(complaint.attachmentOriginalName || safeFileName)}"`
    );
    if (stored.buffer) {
      return res.send(stored.buffer);
    }
    fs.createReadStream(stored.filePath).pipe(res);
  } catch (err) {
    next(err);
  }
});

router.post('/:id/responses', requireAuth, async (req, res, next) => {
  try {
    const schema = z.object({
      message: z.string().trim().min(2, 'Message cannot be empty').max(3000),
      isInternalNote: z.boolean().optional().default(false),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid response' });
    }

    const db = getDb();
    const complaint = await db.findComplaintById(req.params.id);
    if (!complaint) {
      return res.status(404).json({ error: 'Complaint not found.' });
    }

    if (req.user.accountType === 'student' && complaint.studentId !== req.user.id) {
      return res.status(403).json({ error: 'You cannot respond to another student complaint.' });
    }

    const isInternalNote = req.user.accountType === 'admin' ? Boolean(parsed.data.isInternalNote) : false;
    const authorName =
      req.user.accountType === 'admin'
        ? `${req.user.fullName} (${req.user.username})`
        : 'Anonymous Student';

    const response = await db.addResponse({
      complaintId: complaint.id,
      authorId: req.user.id,
      authorRole: req.user.accountType,
      authorName,
      message: parsed.data.message,
      isInternalNote,
    });

    if (req.user.accountType === 'admin' && !isInternalNote) {
      const stu = await db.findStudentById(complaint.studentId);
      if (stu) {
        await notifyRecipient({
          recipientId: stu.id,
          recipientRole: 'student',
          recipientEmail: stu.email,
          type: 'ADMIN_RESPONSE',
          title: `New Admin Response on ${complaint.complaintCode}`,
          message: `${req.user.fullName} responded to "${complaint.title}".`,
          relatedEntityType: 'complaint',
          relatedEntityId: complaint.id,
        });
      }
      await db.createAuditLog({
        actorId: req.user.id,
        actorRole: req.user.role,
        actorUsername: req.user.username,
        action: 'COMPLAINT_RESPONSE_ADDED',
        targetType: 'complaint',
        targetId: complaint.id,
        details: { complaintCode: complaint.complaintCode, isInternalNote },
        ipAddress: req.ip,
      });
    } else if (req.user.accountType === 'student') {
      await notifyAllAdmins({
        type: 'STUDENT_REPLY',
        title: `Student Reply on ${complaint.complaintCode}`,
        message: `Anonymous student added a follow-up message on "${complaint.title}".`,
        relatedEntityType: 'complaint',
        relatedEntityId: complaint.id,
      });
    }

    res.status(201).json({ response });
  } catch (err) {
    next(err);
  }
});

router.post('/:id/reopen', requireAuth, requireStudent, async (req, res, next) => {
  try {
    const schema = z.object({
      reason: z.string().trim().min(5, 'Please explain why you are reopening this complaint').max(1000),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Reason required' });
    }

    const db = getDb();
    const complaint = await db.findComplaintById(req.params.id);
    if (!complaint) return res.status(404).json({ error: 'Complaint not found.' });
    if (complaint.studentId !== req.user.id) return res.status(403).json({ error: 'Access denied.' });
    if (!['Resolved', 'Closed'].includes(complaint.status)) {
      return res.status(400).json({ error: 'Only Resolved or Closed complaints can be reopened.' });
    }

    const fromStatus = complaint.status;
    const updated = await db.updateComplaint(complaint.id, { status: 'Reopened' });

    await db.addComplaintStatusHistory({
      complaintId: complaint.id,
      fromStatus,
      toStatus: 'Reopened',
      note: parsed.data.reason,
      changedById: req.user.id,
      changedByRole: 'student',
      changedByName: 'Anonymous Student',
    });

    await notifyAllAdmins({
      type: 'COMPLAINT_REOPENED',
      title: `Complaint ${complaint.complaintCode} Reopened`,
      message: `Student reopened "${complaint.title}". Reason: ${parsed.data.reason}`,
      relatedEntityType: 'complaint',
      relatedEntityId: complaint.id,
    });

    res.json({ message: 'Complaint reopened successfully.', complaint: updated });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
