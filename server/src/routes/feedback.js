const express = require('express');
const { z } = require('zod');
const rateLimit = require('express-rate-limit');
const { getDb } = require('../db');
const { requireAuth, requireStudent } = require('../middleware/auth');
const { FEEDBACK_CATEGORIES } = require('../constants/domain');
const { formatFeedback } = require('../utils/sanitize');
const { notifyAllAdmins } = require('../services/notificationService');
const { getIdempotentReplay, saveIdempotentResponse } = require('../services/idempotencyService');

const router = express.Router();

const feedbackLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many feedback submissions. Please wait a few minutes.' },
});

const createFeedbackSchema = z.object({
  title: z.string().trim().min(4, 'Title must be at least 4 characters').max(150),
  message: z.string().trim().min(10, 'Detailed message must be at least 10 characters').max(4000),
  category: z.enum(FEEDBACK_CATEGORIES, { errorMap: () => ({ message: 'Select a valid feedback category' }) }),
  isAnonymous: z.boolean().optional().default(false),
});

router.post('/', requireAuth, requireStudent, feedbackLimiter, async (req, res, next) => {
  try {
    const idem = getIdempotentReplay(req);
    if (idem?.hit) {
      res.setHeader('X-Idempotent-Replay', 'true');
      return res.status(idem.hit.statusCode).json(idem.hit.body);
    }

    const parsed = createFeedbackSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid feedback data' });
    }

    const db = getDb();
    const data = parsed.data;
    const year = new Date().getFullYear();
    const seq = await db.nextSequence(`feedback_${year}`);
    const feedbackCode = `FDB-${year}-${String(seq).padStart(4, '0')}`;

    const created = await db.createFeedback({
      feedbackCode,
      studentId: req.user.id,
      isAnonymous: true,
      title: data.title,
      message: data.message,
      category: data.category,
    });

    await notifyAllAdmins({
      type: 'NEW_FEEDBACK',
      title: `New Feedback ${feedbackCode}`,
      message: `Anonymous student submitted feedback "${created.title}" (${created.category}).`,
      relatedEntityType: 'feedback',
      relatedEntityId: created.id,
    });

    const responseBody = {
      message: `Feedback ${feedbackCode} submitted successfully.`,
      feedback: formatFeedback(created, { viewerRole: 'student' }),
    };
    if (idem?.scopedKey) saveIdempotentResponse(idem.scopedKey, 201, responseBody);
    res.status(201).json(responseBody);
  } catch (err) {
    next(err);
  }
});

router.get('/my', requireAuth, requireStudent, async (req, res, next) => {
  try {
    const db = getDb();
    const { category, status, search } = req.query;
    const items = await db.listFeedback({
      studentId: req.user.id,
      category: category ? String(category) : undefined,
      status: status ? String(status) : undefined,
      search: search ? String(search) : undefined,
    });

    res.json({
      feedback: items.map((f) => formatFeedback(f, { viewerRole: 'student' })),
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
