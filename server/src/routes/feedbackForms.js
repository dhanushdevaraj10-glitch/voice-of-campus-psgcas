const express = require('express');
const crypto = require('crypto');
const { z } = require('zod');
const { getDb } = require('../db');
const { requireAuth, requireAdmin, requireStudent } = require('../middleware/auth');
const { FEEDBACK_CATEGORIES } = require('../constants/domain');
const { notifyRecipient, notifyAllAdmins } = require('../services/notificationService');

const router = express.Router();

const QUESTION_TYPES = ['short_text', 'long_text', 'multiple_choice', 'checkboxes', 'dropdown', 'rating'];

const questionSchema = z.object({
  id: z.string().trim().min(1).max(60).optional(),
  label: z.string().trim().min(2, 'Question text is required').max(300),
  type: z.enum(QUESTION_TYPES),
  required: z.boolean().default(true),
  options: z.array(z.string().trim().min(1).max(150)).optional().default([]),
});

const createFormSchema = z.object({
  title: z.string().trim().min(3, 'Form title must be at least 3 characters').max(150),
  description: z.string().trim().max(2000).optional().default(''),
  category: z.enum(FEEDBACK_CATEGORIES, { errorMap: () => ({ message: 'Select a valid category' }) }),
  targetType: z.enum(['all_students', 'department_students', 'specific_students']),
  departmentId: z.string().trim().optional(),
  studentIds: z.array(z.string().trim()).optional().default([]),
  allowAnonymous: z.boolean().optional().default(false),
  questions: z.array(questionSchema).min(1, 'Add at least one question to the form').max(30),
});

function isStudentTargeted(form, student) {
  if (form.targetType === 'all_students') return true;
  if (form.targetType === 'department_students') return form.targetDepartmentId === student.departmentId;
  if (form.targetType === 'specific_students') {
    return Array.isArray(form.targetStudentIds) && (form.targetStudentIds.includes(student.id) || form.targetStudentIds.includes(student.rollNumber));
  }
  return false;
}

function summarizeTarget(form, deptMap, studentMap) {
  if (form.targetType === 'all_students') return 'All Students';
  if (form.targetType === 'department_students') {
    const d = deptMap.get(form.targetDepartmentId);
    return d ? `Department: ${d.name} (${d.code})` : 'Department Students';
  }
  const names = (form.targetStudentIds || [])
    .map((id) => studentMap.get(id)?.rollNumber || id)
    .slice(0, 5);
  const extra = (form.targetStudentIds || []).length > 5 ? ` +${form.targetStudentIds.length - 5} more` : '';
  return `Student(s): ${names.join(', ')}${extra}`;
}

// Admin: Create and send a custom feedback form
router.post('/', requireAuth, requireAdmin, async (req, res, next) => {
  try {
    const parsed = createFormSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid form schema' });
    }

    const data = parsed.data;
    const normalizedQuestions = [];
    for (let i = 0; i < data.questions.length; i++) {
      const q = data.questions[i];
      if (['multiple_choice', 'checkboxes', 'dropdown'].includes(q.type)) {
        const cleanOpts = (q.options || []).map((o) => o.trim()).filter(Boolean);
        if (cleanOpts.length < 2) {
          return res.status(400).json({ error: `Question ${i + 1} ("${q.label}") needs at least 2 options.` });
        }
        normalizedQuestions.push({
          id: q.id || `q_${crypto.randomUUID().slice(0, 8)}`,
          label: q.label,
          type: q.type,
          required: Boolean(q.required),
          options: cleanOpts,
        });
      } else {
        normalizedQuestions.push({
          id: q.id || `q_${crypto.randomUUID().slice(0, 8)}`,
          label: q.label,
          type: q.type,
          required: Boolean(q.required),
          options: [],
        });
      }
    }

    const db = getDb();
    const allStudents = await db.listStudents();
    const activeStudents = allStudents.filter((s) => s.isActive);

    let targetDepartmentId = null;
    let targetStudentIds = [];
    let recipients = [];

    if (data.targetType === 'all_students') {
      recipients = activeStudents;
    } else if (data.targetType === 'department_students') {
      if (!data.departmentId) return res.status(400).json({ error: 'Please select a target department.' });
      const dept = await db.findDepartmentById(data.departmentId);
      if (!dept || !dept.isActive) return res.status(400).json({ error: 'Selected department is invalid or inactive.' });
      targetDepartmentId = dept.id;
      recipients = activeStudents.filter((s) => s.departmentId === dept.id);
    } else if (data.targetType === 'specific_students') {
      if (!data.studentIds || data.studentIds.length === 0) {
        return res.status(400).json({ error: 'Please select at least one student.' });
      }
      const idSet = new Set(data.studentIds);
      recipients = activeStudents.filter((s) => idSet.has(s.id) || idSet.has(s.rollNumber));
      targetStudentIds = recipients.map((s) => s.id);
    }

    if (recipients.length === 0) {
      return res.status(400).json({ error: 'No active student accounts matched the selected target.' });
    }

    const year = new Date().getFullYear();
    const seq = await db.nextSequence(`feedback_form_${year}`);
    const formCode = `FRM-${year}-${String(seq).padStart(4, '0')}`;

    const created = await db.createFeedbackForm({
      formCode,
      title: data.title,
      description: data.description,
      category: data.category,
      questions: normalizedQuestions,
      targetType: data.targetType,
      targetDepartmentId,
      targetStudentIds,
      allowAnonymous: data.allowAnonymous,
      createdByAdminId: req.user.id,
      createdByAdminName: `${req.user.fullName} (${req.user.username})`,
    });

    for (const stu of recipients) {
      await notifyRecipient({
        recipientId: stu.id,
        recipientRole: 'student',
        recipientEmail: stu.email,
        type: 'FEEDBACK_FORM_ASSIGNED',
        title: `New Feedback Form: ${created.title}`,
        message: `You have received a feedback form (${formCode}) to fill out in My Feedback.`,
        relatedEntityType: 'feedback_form',
        relatedEntityId: created.id,
      });
    }

    await db.createAuditLog({
      actorId: req.user.id,
      actorRole: req.user.role,
      actorUsername: `${req.user.username} (${req.user.email})`,
      action: 'FEEDBACK_FORM_CREATED',
      targetType: 'feedback_form',
      targetId: created.id,
      details: {
        formCode: created.formCode,
        title: created.title,
        targetType: created.targetType,
        recipientCount: recipients.length,
        questionCount: normalizedQuestions.length,
      },
      ipAddress: req.ip,
    });

    res.status(201).json({
      message: `Feedback form ${formCode} sent to ${recipients.length} student(s).`,
      form: created,
      recipientCount: recipients.length,
    });
  } catch (err) {
    next(err);
  }
});

// Admin: List all created forms with response counts
router.get('/admin', requireAuth, requireAdmin, async (_req, res, next) => {
  try {
    const db = getDb();
    const [forms, depts, students] = await Promise.all([
      db.listFeedbackForms(),
      db.listDepartments(),
      db.listStudents(),
    ]);
    const deptMap = new Map(depts.map((d) => [d.id, d]));
    const studentMap = new Map(students.map((s) => [s.id, s]));

    const enriched = await Promise.all(
      forms.map(async (f) => ({
        ...f,
        targetSummary: summarizeTarget(f, deptMap, studentMap),
        responseCount: await db.countFeedbackFormResponses(f.id),
      }))
    );

    res.json({ forms: enriched });
  } catch (err) {
    next(err);
  }
});

// Admin: Get a single form + all responses + aggregated summary
router.get('/admin/:id', requireAuth, requireAdmin, async (req, res, next) => {
  try {
    const db = getDb();
    const form = await db.findFeedbackFormById(req.params.id);
    if (!form) return res.status(404).json({ error: 'Feedback form not found.' });

    const [responses, students, depts] = await Promise.all([
      db.listFeedbackFormResponses(form.id),
      db.listStudents(),
      db.listDepartments(),
    ]);
    const studentMap = new Map(students.map((s) => [s.id, s]));
    const deptMap = new Map(depts.map((d) => [d.id, d]));

    const formattedResponses = responses.map((r) => {
      const stu = studentMap.get(r.studentId);
      const dept = stu ? deptMap.get(stu.departmentId) : null;
      const submittedBy = stu
        ? { isAnonymous: false, rollNumber: stu.rollNumber, fullName: stu.fullName, departmentName: dept ? dept.name : '' }
        : { isAnonymous: false, rollNumber: 'Unknown', fullName: 'Unknown Student' };
      return {
        id: r.id,
        isAnonymous: false,
        answers: r.answers,
        submittedBy,
        createdAt: r.createdAt,
      };
    });

    res.json({
      form: {
        ...form,
        targetSummary: summarizeTarget(form, deptMap, studentMap),
      },
      responses: formattedResponses,
    });
  } catch (err) {
    next(err);
  }
});

// Admin: Open or close a feedback form
router.patch('/admin/:id/status', requireAuth, requireAdmin, async (req, res, next) => {
  try {
    const schema = z.object({ isActive: z.boolean() });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'isActive boolean required.' });

    const db = getDb();
    const updated = await db.updateFeedbackForm(req.params.id, { isActive: parsed.data.isActive });
    if (!updated) return res.status(404).json({ error: 'Feedback form not found.' });
    res.json({ form: updated });
  } catch (err) {
    next(err);
  }
});

// Admin: Delete a feedback form and all its submitted responses
router.delete('/admin/:id', requireAuth, requireAdmin, async (req, res, next) => {
  try {
    const db = getDb();
    const deleted = await db.deleteFeedbackForm(req.params.id);
    if (!deleted) return res.status(404).json({ error: 'Feedback form not found.' });

    await db.createAuditLog({
      actorId: req.user.id,
      actorRole: req.user.role,
      actorUsername: `${req.user.username} (${req.user.email})`,
      action: 'FEEDBACK_FORM_DELETED',
      targetType: 'feedback_form',
      targetId: deleted.id,
      details: {
        formCode: deleted.formCode,
        title: deleted.title,
      },
      ipAddress: req.ip,
    });

    res.json({
      message: `Deleted feedback form ${deleted.formCode} and its responses.`,
      deletedFormId: deleted.id,
    });
  } catch (err) {
    next(err);
  }
});

// Student: List feedback forms assigned to this student
router.get('/assigned', requireAuth, requireStudent, async (req, res, next) => {
  try {
    const db = getDb();
    const forms = await db.listFeedbackForms();
    const assigned = forms.filter((f) => isStudentTargeted(f, req.user));

    const enriched = await Promise.all(
      assigned.map(async (f) => {
        const existingResponse = await db.findFeedbackFormResponseByFormAndStudent(f.id, req.user.id);
        return {
          id: f.id,
          formCode: f.formCode,
          title: f.title,
          description: f.description,
          category: f.category,
          questions: f.questions,
          allowAnonymous: f.allowAnonymous,
          isActive: f.isActive,
          createdByAdminName: f.createdByAdminName,
          createdAt: f.createdAt,
          hasSubmitted: Boolean(existingResponse),
          myResponse: existingResponse || null,
        };
      })
    );

    res.json({ forms: enriched });
  } catch (err) {
    next(err);
  }
});

// Student: Get a single assigned feedback form
router.get('/:id', requireAuth, requireStudent, async (req, res, next) => {
  try {
    const db = getDb();
    const form = await db.findFeedbackFormById(req.params.id);
    if (!form) return res.status(404).json({ error: 'Feedback form not found.' });
    if (!isStudentTargeted(form, req.user)) {
      return res.status(403).json({ error: 'This feedback form was not assigned to your account.' });
    }
    const existingResponse = await db.findFeedbackFormResponseByFormAndStudent(form.id, req.user.id);
    res.json({
      form: {
        id: form.id,
        formCode: form.formCode,
        title: form.title,
        description: form.description,
        category: form.category,
        questions: form.questions,
        allowAnonymous: form.allowAnonymous,
        isActive: form.isActive,
        createdByAdminName: form.createdByAdminName,
        createdAt: form.createdAt,
        hasSubmitted: Boolean(existingResponse),
        myResponse: existingResponse || null,
      },
    });
  } catch (err) {
    next(err);
  }
});

// Student: Submit response to an assigned feedback form
router.post('/:id/respond', requireAuth, requireStudent, async (req, res, next) => {
  try {
    const db = getDb();
    const form = await db.findFeedbackFormById(req.params.id);
    if (!form) return res.status(404).json({ error: 'Feedback form not found.' });
    if (!isStudentTargeted(form, req.user)) {
      return res.status(403).json({ error: 'This feedback form was not assigned to your account.' });
    }
    if (!form.isActive) {
      return res.status(400).json({ error: 'This feedback form is closed and no longer accepting responses.' });
    }
    if (await db.findFeedbackFormResponseByFormAndStudent(form.id, req.user.id)) {
      return res.status(409).json({ error: 'You have already submitted a response for this feedback form.' });
    }

    const rawAnswers = req.body?.answers && typeof req.body.answers === 'object' ? req.body.answers : {};
    const isAnonymous = false;
    const sanitizedAnswers = {};

    for (const q of form.questions) {
      const val = rawAnswers[q.id];
      if (q.type === 'checkboxes') {
        const arr = Array.isArray(val) ? val.map((v) => String(v)).filter((v) => q.options.includes(v)) : [];
        if (q.required && arr.length === 0) {
          return res.status(400).json({ error: `Please select at least one option for "${q.label}".` });
        }
        sanitizedAnswers[q.id] = arr;
      } else if (q.type === 'rating') {
        const num = Number(val);
        const hasVal = val !== undefined && val !== null && val !== '';
        if (q.required && (!hasVal || Number.isNaN(num) || num < 1 || num > 5)) {
          return res.status(400).json({ error: `Please select a rating (1 to 5) for "${q.label}".` });
        }
        sanitizedAnswers[q.id] = hasVal && !Number.isNaN(num) ? Math.min(5, Math.max(1, Math.round(num))) : null;
      } else if (q.type === 'multiple_choice' || q.type === 'dropdown') {
        const str = val != null ? String(val).trim() : '';
        if (q.required && !str) {
          return res.status(400).json({ error: `Please select an option for "${q.label}".` });
        }
        if (str && !q.options.includes(str)) {
          return res.status(400).json({ error: `Invalid option selected for "${q.label}".` });
        }
        sanitizedAnswers[q.id] = str;
      } else {
        const str = val != null ? String(val).trim() : '';
        if (q.required && !str) {
          return res.status(400).json({ error: `Please fill in "${q.label}".` });
        }
        sanitizedAnswers[q.id] = str.slice(0, 4000);
      }
    }

    const saved = await db.createFeedbackFormResponse({
      formId: form.id,
      studentId: req.user.id,
      isAnonymous,
      answers: sanitizedAnswers,
    });

    await notifyAllAdmins({
      type: 'NEW_FORM_RESPONSE',
      title: `Form Response: ${form.formCode}`,
      message: `${req.user.rollNumber} submitted a response to "${form.title}".`,
      relatedEntityType: 'feedback',
      relatedEntityId: form.id,
    });

    res.status(201).json({
      message: 'Your feedback form response has been submitted.',
      response: saved,
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
