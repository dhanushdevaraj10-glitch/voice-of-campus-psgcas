# Voice of Campus – Student Feedback & Complaint Management System (PSG CAS)

A full-stack college complaint and feedback management portal built for **PSG College of Arts & Science (PSG CAS)** with real database persistence, role-based authentication, anonymous identity masking, full complaint status lifecycle tracking, file attachments, audit logging, and real-time in-app + optional SMTP email notifications.

## Architecture & Tech Stack
- **Frontend:** React 18, React Router, Vite (`client/`)
- **Backend:** Node.js, Express.js, Zod validation, JWT (`HttpOnly` cookie sessions), `bcryptjs`, `helmet`, `express-rate-limit`, `multer`, `nodemailer` (`server/`)
- **Database:**
  - **Zero-Config Persistent SQLite (`node:sqlite`):** Enabled out of the box when `MONGODB_URI` is blank — persists all data in `server/data/voice_of_campus.db` across page refreshes, logouts, and server restarts.
  - **MongoDB + Mongoose:** Full Mongoose schemas included in `server/src/models/mongoose/index.js` and `server/src/db/mongoAdapter.js`. Set `MONGODB_URI` in `server/.env` to switch directly to MongoDB / MongoDB Atlas.

## Quick Start

1. **Install dependencies:**
   ```bash
   npm run install:all
   ```

2. **Configure environment (optional):**
   Copy `server/.env.example` to `server/.env` and configure `MONGODB_URI` (optional) and `SMTP_*` credentials (optional for transactional emails).

3. **Build the React frontend (for single-server production mode):**
   ```bash
   npm run build
   npm start
   ```
   Open `http://localhost:5000`.

   Or run backend and frontend dev servers separately:
   ```bash
   npm run dev:server
   npm run dev:client
   ```
   Open `http://localhost:5173`.

## First-Time Administrator Setup (No Hardcoded Passwords)
- On first launch when zero administrator accounts exist in the database, the login screen offers **"Initialize Chief Admin Account (PSGCAS)"**.
- Create your initial `PSGCAS` Super Administrator account with a strong password. Once created, that one-time setup endpoint locks permanently.
- Additional administrators (e.g. `PSGCAS_DEAN`, `PSGCAS_IT`) are created securely inside **Admin Console → Accounts**.
- Students self-register using their college Roll Number (e.g., `24BCC501`) via **Register with Roll Number**.

## Running Tests
```bash
npm test
```
