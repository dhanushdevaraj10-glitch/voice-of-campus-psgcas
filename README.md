# Voice of Campus — PSG CAS

> **Student Feedback, Grievance Redressal & Institutional Survey Portal** for **PSG College of Arts & Science (PSG CAS)**

[![Live Demo](https://img.shields.io/badge/Live%20Site-voice--of--campus--psgcas.netlify.app-0f6cbf?style=for-the-badge&logo=netlify&logoColor=white)](https://voice-of-campus-psgcas.netlify.app)
[![React 18](https://img.shields.io/badge/React-18.3-20232a?style=for-the-badge&logo=react&logoColor=61dafb)](https://react.dev/)
[![Node.js](https://img.shields.io/badge/Node.js-22%2F24-339933?style=for-the-badge&logo=nodedotjs&logoColor=white)](https://nodejs.org/)
[![Express.js](https://img.shields.io/badge/Express-4.21-111827?style=for-the-badge&logo=express&logoColor=white)](https://expressjs.com/)
[![MongoDB Atlas](https://img.shields.io/badge/MongoDB-Atlas%20M0-47A248?style=for-the-badge&logo=mongodb&logoColor=white)](https://www.mongodb.com/atlas)
[![SQLite](https://img.shields.io/badge/SQLite-node%3Asqlite-003B57?style=for-the-badge&logo=sqlite&logoColor=white)](https://nodejs.org/api/sqlite.html)

**Voice of Campus** is a full-stack campus grievance and feedback management platform featuring role-based authentication, confidential student identity masking on complaints and open feedback, multi-stage complaint lifecycle tracking, a dynamic Google-Forms-style survey builder, permanent cloud attachment storage, transactional email delivery, and built-in observability.

---

## Live Deployment

- **Production Portal:** [https://voice-of-campus-psgcas.netlify.app](https://voice-of-campus-psgcas.netlify.app)
- **Administrator Portal:** [https://voice-of-campus-psgcas.netlify.app/admin/login](https://voice-of-campus-psgcas.netlify.app/admin/login)
- **API Health Endpoint:** [https://voice-of-campus-psgcas.netlify.app/api/health](https://voice-of-campus-psgcas.netlify.app/api/health)

---

## Screenshots

### Desktop & Mobile Views

| Desktop View (`1440×900`) — Student Portal | Mobile View (`390×844`) — Responsive Layout |
| :---: | :---: |
| ![Desktop Student Login](docs/screenshots/desktop-login.png) | ![Mobile Student Login](docs/screenshots/mobile-login.png) |

### Administrator Portal (`1440×900`)

![Desktop Administrator Portal](docs/screenshots/desktop-admin-portal.png)

---

## Key Features

### Student Portal
- **Roll-Number Registration & Auth:** Self-registration with Roll Number, email, department, and batch year using `HttpOnly` JWT cookie sessions.
- **Anonymous Grievance Protection:** Student names, roll numbers, and emails are automatically masked as `Anonymous Student` / `Anonymous` across admin complaint views and general feedback queues.
- **8-Stage Complaint Lifecycle:** Track complaints from `Submitted` → `Under Review` → `Assigned` → `In Progress` → `Resolved` / `Closed` / `Rejected`, with the ability to reopen resolved cases (`Reopened`).
- **Evidence Uploads:** Attach supporting JPG, PNG, WebP, or PDF files (up to 5 MB), stored persistently in **Netlify Blobs** in production or `server/uploads/` locally.
- **Mobile-First Experience:** Responsive smartphone layout (`<= 640px` / `<= 860px`) with a fixed bottom navigation bar (`Home`, `Submit Complaint`, `Submit Feedback`, `More`) featuring an animated active indicator.

### Administrator & Department Governance
- **Multi-Role RBAC (`super_admin`, `admin`, `department_admin`):** One-time locked Chief Super Admin bootstrap (`PSGCAS`), delegate admin creation, student password resets, account activation/deactivation, and department management (`B.Com Computer Application - B (BCC)` seeded by default).
- **Dynamic Feedback Form Builder:** Create multi-question surveys (`short_text`, `long_text`, `multiple_choice`, `checkboxes`, `dropdown`, `rating`), target `all_students`, `department_students`, or `specific_students`, prevent duplicate submissions (`409 Conflict`), view responses with Roll Number attribution in the Feedback Inbox, and cascade-delete forms atomically.
- **Targeted Notifications & Email Relay:** Send in-app notifications to all students or targeted recipients with real-time **Server-Sent Events (`GET /api/notifications/stream`)** + 30s fallback polling and optional **SMTP** email delivery (configured with Brevo SMTP).
- **Audit Trail & System Monitoring:** Full administrative audit logs (`audit_logs` / `auditlogs`) and live health telemetry cards (`Requests Served`, `Avg Latency`, `Live SSE Streams`, `Cache Hits`, `5XX Errors`, `Memory RSS`).

### Reliability & Security
- **Zero-Config Dual Database Architecture:** Automatically runs on Node's built-in `node:sqlite` (WAL mode + foreign keys) locally when `MONGODB_URI` is unset, or switches seamlessly to **MongoDB + Mongoose** (`mongoAdapter.js`) when `MONGODB_URI` is provided.
- **Atomic Transactions & Idempotency:** Multi-step complaint writes and form deletions run inside atomic transactions (`runInTransaction`), and student submissions attach `Idempotency-Key` headers to prevent duplicate entries on retries.
- **Defense in Depth:** `bcryptjs` password hashing (12 rounds), JWT `tokenVersion` revocation (`/api/auth/logout-all`), 5-attempt login lockout cooldowns, `helmet` security headers, `zod` input validation, `cors`, and `express-rate-limit`.

---

## Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | React 18, React Router v6, Vite 5, Lucide React, CSS3 |
| **Backend** | Node.js (v22/v24), Express 4, Zod, `bcryptjs`, `jsonwebtoken`, `helmet`, `cors`, `express-rate-limit`, `multer`, `nodemailer`, `serverless-http` |
| **Databases** | MongoDB Atlas (Mongoose 8) & SQLite (`node:sqlite`) |
| **Cloud & Storage** | Netlify (Static CDN + Netlify Functions), `@netlify/blobs`, Brevo SMTP Relay |
| **Testing** | Node.js built-in test runner (`node:test`) & `node:assert/strict` |

---

## Project Structure

```text
PSG CAS/
├── client/                         # React 18 + Vite SPA
│   ├── public/                     # Static PSG CAS crest & campus imagery
│   └── src/
│       ├── api/client.js           # Fetch wrapper + Idempotency-Key helpers
│       ├── components/             # AppShell, PageLoader, StatusBadge, CampusFooter
│       ├── context/AuthContext.jsx # Session & post-login transition state
│       ├── pages/                  # Student & Admin views + System Monitoring UI
│       └── App.jsx                 # Protected role-based routing
├── server/                         # Express REST API & dual DB adapters
│   ├── src/
│   │   ├── config/env.js           # Env loader + serverless /tmp fallback
│   │   ├── constants/domain.js     # Complaint & feedback categories/statuses
│   │   ├── db/                     # sqliteAdapter.js, mongoAdapter.js, index.js
│   │   ├── middleware/             # auth.js (JWT + RBAC), upload.js (Multer)
│   │   ├── models/mongoose/        # Mongoose schemas (14 collections)
│   │   ├── routes/                 # auth, complaints, feedback, feedbackForms, notifications, departments, admin
│   │   ├── services/               # attachmentService (@netlify/blobs), cacheService, idempotencyService, monitoringService, realtimeService, emailService, notificationService
│   │   ├── utils/sanitize.js       # Identity masking & public DTO formatters
│   │   ├── app.js                  # Express app, CSP, CORS, telemetry, static SPA
│   │   ├── serverless.js           # Netlify Functions / Lambda wrapper
│   │   └── index.js                # Standard HTTP server entry point
│   └── tests/api.test.js           # End-to-end API, privacy, RBAC & restart suite
├── netlify/functions/api.cjs       # Netlify Functions serverless entry point
├── docs/screenshots/               # Desktop & mobile application screenshots
├── netlify.toml                    # Netlify build, esbuild bundler & SPA/API redirects
├── render.yaml                     # Render Free Web Service blueprint
└── package.json                    # Root monorepo scripts
```

---

## Local Development Setup

### Prerequisites
- **Node.js `>= 22.5.0`** (tested on `v24.11.1` for built-in `node:sqlite`)
- **npm**

### Quick Start
1. **Install all dependencies:**
   ```bash
   npm run install:all
   ```
2. **Optional environment configuration:**
   Copy [`server/.env.example`](server/.env.example) to `server/.env` if you want to connect MongoDB Atlas or SMTP locally (leave `MONGODB_URI` blank to use local persistent SQLite in `server/data/voice_of_campus.db`).
3. **Run in single-server production mode:**
   ```bash
   npm run build
   npm start
   ```
   Open [http://localhost:5000](http://localhost:5000).
4. **Or run separate dev servers (hot reload):**
   ```bash
   npm run dev:server   # API on http://localhost:5000
   npm run dev:client   # Vite dev server on http://localhost:5173
   ```

### First-Time Admin Setup
- On a fresh database (`needsInitialAdmin: true`), visit `/admin/login` and click **Initialize Chief Admin Account (PSGCAS)**.
- Once the initial `super_admin` is created, self-bootstrap locks permanently and additional admins must be created by an authorized administrator under **Admin Console → Accounts**.

---

## Environment Variables

| Variable | Description | Default / Required |
| :--- | :--- | :--- |
| `PORT` | Backend HTTP port | `5000` |
| `NODE_ENV` | `development` or `production` (`secure` cookies) | `development` |
| `CLIENT_ORIGIN` | Allowed frontend origin & password-reset link base URL | `http://localhost:5173` (auto-falls back to `URL` / `RENDER_EXTERNAL_URL`) |
| `MONGODB_URI` | MongoDB / Atlas connection URI (`dbDriver: "mongodb"`) | Optional (empty → SQLite) |
| `JWT_SECRET` | Secret key (>= 32 chars) for signing auth tokens | Auto-generated locally in `server/data/.jwt_secret`; **required in serverless prod** |
| `JWT_EXPIRES_IN` | JWT session expiration | `12h` |
| `INITIAL_SETUP_KEY` | Optional extra setup key for initial `super_admin` creation | Optional |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` | Optional SMTP relay settings (e.g., Brevo or Gmail App Password) | Optional |

---

## Automated Testing

Run the end-to-end backend test suite (covers auth bootstrap, RBAC, anonymous masking, attachments, custom feedback forms, `Idempotency-Key` replay, monitoring metrics, and SQLite persistence across server restarts):

```bash
npm test
```

---

## Cloud Deployment

- **Netlify (Active Production Setup):** Configured via [`netlify.toml`](netlify.toml) + [`netlify/functions/api.cjs`](netlify/functions/api.cjs) with **MongoDB Atlas (M0)**, **`@netlify/blobs`** for persistent file uploads, and **Brevo SMTP**.
- **Render Blueprint:** Also includes [`render.yaml`](render.yaml) for single-container Node Web Service deployment.

---

## Author

**Dhanush D**
- GitHub: [@dhanushdevaraj10-glitch](https://github.com/dhanushdevaraj10-glitch)
- Project Repository: [voice-of-campus-psgcas](https://github.com/dhanushdevaraj10-glitch/voice-of-campus-psgcas)
