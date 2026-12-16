const express = require('express');
const env = require('../config/env');
const { getDb } = require('../db');
const { requireAuth } = require('../middleware/auth');
const { subscribeClient } = require('../services/realtimeService');

const router = express.Router();

router.get('/stream', requireAuth, async (req, res, next) => {
  try {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    if (typeof res.flushHeaders === 'function') res.flushHeaders();

    const db = getDb();
    const unreadCount = await db.countUnreadNotifications(req.user.id, req.user.accountType);

    if (env.isServerless) {
      res.write(`retry: 30000\nevent: connected\ndata: ${JSON.stringify({ unreadCount, mode: 'poll' })}\n\n`);
      return res.end();
    }

    res.write(`event: connected\ndata: ${JSON.stringify({ unreadCount })}\n\n`);

    const unsubscribe = subscribeClient(req.user.accountType, req.user.id, res);
    const heartbeat = setInterval(() => {
      try {
        res.write(': ping\n\n');
      } catch {
        clearInterval(heartbeat);
        unsubscribe();
      }
    }, 25000);

    req.on('close', () => {
      clearInterval(heartbeat);
      unsubscribe();
    });
  } catch (err) {
    next(err);
  }
});

router.get('/', requireAuth, async (req, res, next) => {
  try {
    const db = getDb();
    const [notifications, unreadCount] = await Promise.all([
      db.listNotifications(req.user.id, req.user.accountType, { limit: 60 }),
      db.countUnreadNotifications(req.user.id, req.user.accountType),
    ]);
    res.json({ notifications, unreadCount });
  } catch (err) {
    next(err);
  }
});

router.patch('/:id/read', requireAuth, async (req, res, next) => {
  try {
    const db = getDb();
    const ok = await db.markNotificationRead(req.params.id, req.user.id, req.user.accountType);
    if (!ok) return res.status(404).json({ error: 'Notification not found.' });
    const unreadCount = await db.countUnreadNotifications(req.user.id, req.user.accountType);
    res.json({ unreadCount });
  } catch (err) {
    next(err);
  }
});

router.post('/read-all', requireAuth, async (req, res, next) => {
  try {
    const db = getDb();
    await db.markAllNotificationsRead(req.user.id, req.user.accountType);
    res.json({ unreadCount: 0 });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
