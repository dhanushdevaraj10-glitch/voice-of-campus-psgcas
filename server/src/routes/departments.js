const express = require('express');
const { getDb } = require('../db');
const cache = require('../services/cacheService');

const router = express.Router();

router.get('/', async (_req, res, next) => {
  try {
    const cached = cache.get('departments:active');
    if (cached) {
      res.setHeader('X-Cache', 'HIT');
      return res.json({ departments: cached });
    }
    const db = getDb();
    const departments = await db.listDepartments({ activeOnly: true });
    cache.set('departments:active', departments, 60_000);
    res.setHeader('X-Cache', 'MISS');
    res.json({ departments });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
