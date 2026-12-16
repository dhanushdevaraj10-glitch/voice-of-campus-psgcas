const express = require('express');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const helmet = require('helmet');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const rateLimit = require('express-rate-limit');
const env = require('./config/env');
const monitoring = require('./services/monitoringService');
const { getRealtimeStats } = require('./services/realtimeService');

const authRoutes = require('./routes/auth');
const departmentRoutes = require('./routes/departments');
const complaintRoutes = require('./routes/complaints');
const feedbackRoutes = require('./routes/feedback');
const feedbackFormRoutes = require('./routes/feedbackForms');
const notificationRoutes = require('./routes/notifications');
const adminRoutes = require('./routes/admin');

function createApp() {
  const app = express();
  app.set('trust proxy', 1);

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'same-site' },
      contentSecurityPolicy: {
        directives: {
          ...helmet.contentSecurityPolicy.getDefaultDirectives(),
          'frame-src': ["'self'", 'https://maps.google.com', 'https://www.google.com'],
        },
      },
    })
  );

  const allowedOrigins = new Set(
    [
      env.clientOrigin,
      process.env.RENDER_EXTERNAL_URL,
      process.env.URL,
      process.env.DEPLOY_PRIME_URL,
    ].filter(Boolean)
  );
  app.use(
    cors({
      origin(origin, callback) {
        if (!origin || allowedOrigins.has(origin)) {
          return callback(null, true);
        }
        return callback(null, false);
      },
      credentials: true,
    })
  );

  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: true, limit: '1mb' }));
  app.use(cookieParser());

  app.use((req, res, next) => {
    const requestId = req.get('X-Request-Id') || crypto.randomUUID().slice(0, 12);
    const startNs = process.hrtime.bigint();
    res.setHeader('X-Request-Id', requestId);
    res.on('finish', () => {
      const durationMs = Number(process.hrtime.bigint() - startNs) / 1e6;
      monitoring.recordRequest({
        method: req.method,
        path: req.originalUrl.split('?')[0],
        status: res.statusCode,
        durationMs,
        requestId,
      });
    });
    next();
  });

  app.use(
    '/api',
    rateLimit({
      windowMs: 15 * 60 * 1000,
      max: 600,
      standardHeaders: true,
      legacyHeaders: false,
      keyGenerator: (req) =>
        req.ip || req.headers['x-nf-client-connection-ip'] || req.headers['x-forwarded-for'] || 'anonymous',
    })
  );

  app.get('/api/health', (_req, res) => {
    const snap = monitoring.getSnapshot();
    const realtime = getRealtimeStats();
    res.json({
      status: 'ok',
      service: 'voice-of-campus',
      dbDriver: env.dbDriver,
      uptimeSeconds: snap.uptimeSeconds,
      totalRequests: snap.totalRequests,
      avgLatencyMs: snap.avgLatencyMs,
      realtimeConnections: realtime.connections,
    });
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/departments', departmentRoutes);
  app.use('/api/complaints', complaintRoutes);
  app.use('/api/feedback', feedbackRoutes);
  app.use('/api/feedback-forms', feedbackFormRoutes);
  app.use('/api/notifications', notificationRoutes);
  app.use('/api/admin', adminRoutes);

  // Serve built React client in production when client/dist exists
  const clientDist = path.resolve(__dirname, '../../client/dist');
  if (fs.existsSync(clientDist)) {
    app.use(
      express.static(clientDist, {
        setHeaders(res, filePath) {
          if (filePath.includes(`${path.sep}assets${path.sep}`)) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          } else if (path.basename(filePath) === 'index.html') {
            res.setHeader('Cache-Control', 'no-cache');
          }
        },
      })
    );
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api')) return next();
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(path.join(clientDist, 'index.html'));
    });
  }

  app.use('/api/*', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  app.use((err, _req, res, _next) => {
    console.error('[ServerError]', err);
    if (err.code === 'SQLITE_CONSTRAINT_UNIQUE' || err.code === 11000) {
      return res.status(409).json({ error: 'Duplicate record violates a unique constraint.' });
    }
    res.status(err.status || 500).json({
      error: env.nodeEnv === 'production' ? 'Internal server error.' : err.message || 'Internal server error.',
    });
  });

  return app;
}

module.exports = { createApp };
