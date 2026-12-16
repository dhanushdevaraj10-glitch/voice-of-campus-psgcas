const builtinSqliteId = ['node', 'sqlite'].join(':');
const sqliteModule =
  (typeof process.getBuiltinModule === 'function' && process.getBuiltinModule(builtinSqliteId)) ||
  require(builtinSqliteId);
const { DatabaseSync } = sqliteModule;
const crypto = require('crypto');

function genId() {
  return crypto.randomUUID();
}

function nowIso() {
  return new Date().toISOString();
}

function parseBool(val) {
  return Boolean(val);
}

class SqliteAdapter {
  constructor(dbPath) {
    this.dbPath = dbPath;
    this.db = null;
    this._txDepth = 0;
  }

  async runInTransaction(fn) {
    if (!this.db) return fn();
    const isOuter = this._txDepth === 0;
    this._txDepth += 1;
    if (isOuter) this.db.exec('BEGIN IMMEDIATE;');
    try {
      const result = await fn();
      if (isOuter) this.db.exec('COMMIT;');
      return result;
    } catch (err) {
      if (isOuter) {
        try {
          this.db.exec('ROLLBACK;');
        } catch {
          // Ignore rollback error if transaction already aborted
        }
      }
      throw err;
    } finally {
      this._txDepth -= 1;
    }
  }

  async connect() {
    this.db = new DatabaseSync(this.dbPath);
    this.db.exec('PRAGMA journal_mode = WAL;');
    this.db.exec('PRAGMA foreign_keys = ON;');
    this.initSchema();
  }

  async close() {
    if (this.db) {
      this.db.close();
      this.db = null;
    }
  }

  initSchema() {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS departments (
        id TEXT PRIMARY KEY,
        code TEXT NOT NULL UNIQUE,
        name TEXT NOT NULL,
        category TEXT NOT NULL DEFAULT 'Academic',
        head_name TEXT DEFAULT '',
        email TEXT DEFAULT '',
        is_active INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS students (
        id TEXT PRIMARY KEY,
        roll_number TEXT NOT NULL UNIQUE,
        full_name TEXT NOT NULL,
        email TEXT NOT NULL UNIQUE,
        phone TEXT DEFAULT '',
        department_id TEXT NOT NULL,
        batch_year TEXT NOT NULL,
        password_hash TEXT NOT NULL,
        token_version INTEGER NOT NULL DEFAULT 1,
        is_active INTEGER NOT NULL DEFAULT 1,
        last_login_at TEXT DEFAULT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        FOREIGN KEY (department_id) REFERENCES departments(id)
      );

      CREATE TABLE IF NOT EXISTS admins (
        id TEXT PRIMARY KEY,
        username TEXT NOT NULL,
        full_name TEXT NOT NULL,
        email TEXT NOT NULL UNIQUE,
        designation TEXT NOT NULL DEFAULT 'Administrator',
        department_id TEXT DEFAULT NULL,
        role TEXT NOT NULL DEFAULT 'admin',
        password_hash TEXT NOT NULL,
        token_version INTEGER NOT NULL DEFAULT 1,
        is_active INTEGER NOT NULL DEFAULT 1,
        created_by_admin_id TEXT DEFAULT NULL,
        last_login_at TEXT DEFAULT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS complaints (
        id TEXT PRIMARY KEY,
        complaint_code TEXT NOT NULL UNIQUE,
        student_id TEXT NOT NULL,
        is_anonymous INTEGER NOT NULL DEFAULT 0,
        title TEXT NOT NULL,
        description TEXT NOT NULL,
        category TEXT NOT NULL,
        department_id TEXT NOT NULL,
        assigned_department_id TEXT DEFAULT NULL,
        location TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'Submitted',
        resolution_details TEXT DEFAULT '',
        rejection_reason TEXT DEFAULT '',
        attachment_id TEXT DEFAULT NULL,
        attachment_stored_name TEXT DEFAULT NULL,
        attachment_original_name TEXT DEFAULT NULL,
        attachment_mime_type TEXT DEFAULT NULL,
        attachment_size INTEGER DEFAULT 0,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        FOREIGN KEY (student_id) REFERENCES students(id),
        FOREIGN KEY (department_id) REFERENCES departments(id)
      );

      CREATE TABLE IF NOT EXISTS feedback (
        id TEXT PRIMARY KEY,
        feedback_code TEXT NOT NULL UNIQUE,
        student_id TEXT NOT NULL,
        is_anonymous INTEGER NOT NULL DEFAULT 0,
        title TEXT NOT NULL,
        message TEXT NOT NULL,
        category TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'Submitted',
        admin_reply TEXT DEFAULT '',
        replied_by_admin_id TEXT DEFAULT NULL,
        replied_by_admin_name TEXT DEFAULT '',
        replied_at TEXT DEFAULT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        FOREIGN KEY (student_id) REFERENCES students(id)
      );

      CREATE TABLE IF NOT EXISTS responses (
        id TEXT PRIMARY KEY,
        complaint_id TEXT NOT NULL,
        author_id TEXT NOT NULL,
        author_role TEXT NOT NULL,
        author_name TEXT NOT NULL,
        message TEXT NOT NULL,
        is_internal_note INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        FOREIGN KEY (complaint_id) REFERENCES complaints(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS complaint_status_history (
        id TEXT PRIMARY KEY,
        complaint_id TEXT NOT NULL,
        from_status TEXT DEFAULT NULL,
        to_status TEXT NOT NULL,
        note TEXT DEFAULT '',
        changed_by_id TEXT NOT NULL,
        changed_by_role TEXT NOT NULL,
        changed_by_name TEXT NOT NULL,
        created_at TEXT NOT NULL,
        FOREIGN KEY (complaint_id) REFERENCES complaints(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS notifications (
        id TEXT PRIMARY KEY,
        recipient_id TEXT NOT NULL,
        recipient_role TEXT NOT NULL,
        type TEXT NOT NULL,
        title TEXT NOT NULL,
        message TEXT NOT NULL,
        related_entity_type TEXT NOT NULL DEFAULT 'system',
        related_entity_id TEXT DEFAULT NULL,
        is_read INTEGER NOT NULL DEFAULT 0,
        email_sent INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS audit_logs (
        id TEXT PRIMARY KEY,
        actor_id TEXT NOT NULL,
        actor_role TEXT NOT NULL,
        actor_username TEXT NOT NULL,
        action TEXT NOT NULL,
        target_type TEXT NOT NULL,
        target_id TEXT DEFAULT NULL,
        details_json TEXT NOT NULL DEFAULT '{}',
        ip_address TEXT DEFAULT '',
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS counters (
        name TEXT PRIMARY KEY,
        seq INTEGER NOT NULL DEFAULT 0
      );

      CREATE TABLE IF NOT EXISTS password_reset_tokens (
        id TEXT PRIMARY KEY,
        account_id TEXT NOT NULL,
        account_role TEXT NOT NULL,
        token_hash TEXT NOT NULL,
        expires_at TEXT NOT NULL,
        used_at TEXT DEFAULT NULL,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS login_lockouts (
        lock_key TEXT PRIMARY KEY,
        failed_attempts INTEGER NOT NULL DEFAULT 0,
        locked_until TEXT DEFAULT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS feedback_forms (
        id TEXT PRIMARY KEY,
        form_code TEXT NOT NULL UNIQUE,
        title TEXT NOT NULL,
        description TEXT DEFAULT '',
        category TEXT NOT NULL,
        questions_json TEXT NOT NULL DEFAULT '[]',
        target_type TEXT NOT NULL,
        target_department_id TEXT DEFAULT NULL,
        target_student_ids_json TEXT NOT NULL DEFAULT '[]',
        allow_anonymous INTEGER NOT NULL DEFAULT 1,
        is_active INTEGER NOT NULL DEFAULT 1,
        created_by_admin_id TEXT NOT NULL,
        created_by_admin_name TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS feedback_form_responses (
        id TEXT PRIMARY KEY,
        form_id TEXT NOT NULL,
        student_id TEXT NOT NULL,
        is_anonymous INTEGER NOT NULL DEFAULT 0,
        answers_json TEXT NOT NULL DEFAULT '{}',
        created_at TEXT NOT NULL,
        UNIQUE(form_id, student_id),
        FOREIGN KEY (form_id) REFERENCES feedback_forms(id) ON DELETE CASCADE,
        FOREIGN KEY (student_id) REFERENCES students(id)
      );

      CREATE INDEX IF NOT EXISTS idx_complaints_student ON complaints(student_id);
      CREATE INDEX IF NOT EXISTS idx_complaints_status ON complaints(status);
      CREATE INDEX IF NOT EXISTS idx_complaints_dept ON complaints(department_id);
      CREATE INDEX IF NOT EXISTS idx_feedback_student ON feedback(student_id);
      CREATE INDEX IF NOT EXISTS idx_notifications_recipient ON notifications(recipient_id, recipient_role, is_read);
      CREATE INDEX IF NOT EXISTS idx_history_complaint ON complaint_status_history(complaint_id);
      CREATE INDEX IF NOT EXISTS idx_responses_complaint ON responses(complaint_id);
      CREATE INDEX IF NOT EXISTS idx_audit_logs_created ON audit_logs(created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_feedback_forms_active ON feedback_forms(is_active, created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_admins_email ON admins(email);
    `);

    // Migrate existing admins table if username still carries a UNIQUE constraint
    const tableInfo = this.db.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='admins'").get();
    if (tableInfo?.sql && /username\s+TEXT\s+NOT\s+NULL\s+UNIQUE/i.test(tableInfo.sql)) {
      this.db.exec(`
        BEGIN IMMEDIATE;
        CREATE TABLE admins_migrated (
          id TEXT PRIMARY KEY,
          username TEXT NOT NULL,
          full_name TEXT NOT NULL,
          email TEXT NOT NULL UNIQUE,
          designation TEXT NOT NULL DEFAULT 'Administrator',
          department_id TEXT DEFAULT NULL,
          role TEXT NOT NULL DEFAULT 'admin',
          password_hash TEXT NOT NULL,
          token_version INTEGER NOT NULL DEFAULT 1,
          is_active INTEGER NOT NULL DEFAULT 1,
          created_by_admin_id TEXT DEFAULT NULL,
          last_login_at TEXT DEFAULT NULL,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );
        INSERT INTO admins_migrated SELECT * FROM admins;
        DROP TABLE admins;
        ALTER TABLE admins_migrated RENAME TO admins;
        COMMIT;
      `);
    }
  }

  _mapDepartment(r) {
    if (!r) return null;
    return {
      id: r.id,
      code: r.code,
      name: r.name,
      category: r.category,
      headName: r.head_name,
      email: r.email,
      isActive: parseBool(r.is_active),
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    };
  }

  _mapStudent(r) {
    if (!r) return null;
    return {
      id: r.id,
      rollNumber: r.roll_number,
      fullName: r.full_name,
      email: r.email,
      phone: r.phone,
      departmentId: r.department_id,
      batchYear: r.batch_year,
      passwordHash: r.password_hash,
      tokenVersion: r.token_version,
      isActive: parseBool(r.is_active),
      lastLoginAt: r.last_login_at,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    };
  }

  _mapAdmin(r) {
    if (!r) return null;
    return {
      id: r.id,
      username: r.username,
      fullName: r.full_name,
      email: r.email,
      designation: r.designation,
      departmentId: r.department_id,
      role: r.role,
      passwordHash: r.password_hash,
      tokenVersion: r.token_version,
      isActive: parseBool(r.is_active),
      createdByAdminId: r.created_by_admin_id,
      lastLoginAt: r.last_login_at,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    };
  }

  _mapComplaint(r) {
    if (!r) return null;
    return {
      id: r.id,
      complaintCode: r.complaint_code,
      studentId: r.student_id,
      isAnonymous: parseBool(r.is_anonymous),
      title: r.title,
      description: r.description,
      category: r.category,
      departmentId: r.department_id,
      assignedDepartmentId: r.assigned_department_id,
      location: r.location,
      status: r.status,
      resolutionDetails: r.resolution_details,
      rejectionReason: r.rejection_reason,
      attachmentId: r.attachment_id,
      attachmentStoredName: r.attachment_stored_name,
      attachmentOriginalName: r.attachment_original_name,
      attachmentMimeType: r.attachment_mime_type,
      attachmentSize: r.attachment_size,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    };
  }

  _mapFeedback(r) {
    if (!r) return null;
    return {
      id: r.id,
      feedbackCode: r.feedback_code,
      studentId: r.student_id,
      isAnonymous: parseBool(r.is_anonymous),
      title: r.title,
      message: r.message,
      category: r.category,
      status: r.status,
      adminReply: r.admin_reply,
      repliedByAdminId: r.replied_by_admin_id,
      repliedByAdminName: r.replied_by_admin_name,
      repliedAt: r.replied_at,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    };
  }

  _mapResponse(r) {
    if (!r) return null;
    return {
      id: r.id,
      complaintId: r.complaint_id,
      authorId: r.author_id,
      authorRole: r.author_role,
      authorName: r.author_name,
      message: r.message,
      isInternalNote: parseBool(r.is_internal_note),
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    };
  }

  _mapHistory(r) {
    if (!r) return null;
    return {
      id: r.id,
      complaintId: r.complaint_id,
      fromStatus: r.from_status,
      toStatus: r.to_status,
      note: r.note,
      changedById: r.changed_by_id,
      changedByRole: r.changed_by_role,
      changedByName: r.changed_by_name,
      createdAt: r.created_at,
    };
  }

  _mapNotification(r) {
    if (!r) return null;
    return {
      id: r.id,
      recipientId: r.recipient_id,
      recipientRole: r.recipient_role,
      type: r.type,
      title: r.title,
      message: r.message,
      relatedEntityType: r.related_entity_type,
      relatedEntityId: r.related_entity_id,
      isRead: parseBool(r.is_read),
      emailSent: parseBool(r.email_sent),
      createdAt: r.created_at,
    };
  }

  _mapAuditLog(r) {
    if (!r) return null;
    let details = {};
    try {
      details = JSON.parse(r.details_json || '{}');
    } catch {
      details = {};
    }
    return {
      id: r.id,
      actorId: r.actor_id,
      actorRole: r.actor_role,
      actorUsername: r.actor_username,
      action: r.action,
      targetType: r.target_type,
      targetId: r.target_id,
      details,
      ipAddress: r.ip_address,
      createdAt: r.created_at,
    };
  }

  async nextSequence(name) {
    return this.runInTransaction(async () => {
      this.db.prepare('INSERT INTO counters (name, seq) VALUES (?, 0) ON CONFLICT(name) DO NOTHING').run(name);
      this.db.prepare('UPDATE counters SET seq = seq + 1 WHERE name = ?').run(name);
      const row = this.db.prepare('SELECT seq FROM counters WHERE name = ?').get(name);
      return row.seq;
    });
  }

  // Departments
  async countDepartments() {
    return this.db.prepare('SELECT COUNT(*) AS cnt FROM departments').get().cnt;
  }

  async listDepartments({ activeOnly = false } = {}) {
    const sql = activeOnly
      ? 'SELECT * FROM departments WHERE is_active = 1 ORDER BY name ASC'
      : 'SELECT * FROM departments ORDER BY name ASC';
    return this.db.prepare(sql).all().map((r) => this._mapDepartment(r));
  }

  async findDepartmentById(id) {
    return this._mapDepartment(this.db.prepare('SELECT * FROM departments WHERE id = ?').get(id));
  }

  async findDepartmentByCode(code) {
    return this._mapDepartment(this.db.prepare('SELECT * FROM departments WHERE code = ?').get(String(code).toUpperCase()));
  }

  async createDepartment(data) {
    const id = genId();
    const now = nowIso();
    this.db
      .prepare(
        `INSERT INTO departments (id, code, name, category, head_name, email, is_active, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(id, data.code.toUpperCase(), data.name, data.category || 'Academic', data.headName || '', data.email || '', data.isActive === false ? 0 : 1, now, now);
    return this.findDepartmentById(id);
  }

  async updateDepartment(id, updates) {
    const existing = await this.findDepartmentById(id);
    if (!existing) return null;
    const now = nowIso();
    this.db
      .prepare(
        `UPDATE departments SET code = ?, name = ?, category = ?, head_name = ?, email = ?, is_active = ?, updated_at = ? WHERE id = ?`
      )
      .run(
        (updates.code ?? existing.code).toUpperCase(),
        updates.name ?? existing.name,
        updates.category ?? existing.category,
        updates.headName ?? existing.headName,
        updates.email ?? existing.email,
        (updates.isActive ?? existing.isActive) ? 1 : 0,
        now,
        id
      );
    return this.findDepartmentById(id);
  }

  // Students
  async findStudentById(id) {
    return this._mapStudent(this.db.prepare('SELECT * FROM students WHERE id = ?').get(id));
  }

  async findStudentByRollNumber(rollNumber) {
    return this._mapStudent(this.db.prepare('SELECT * FROM students WHERE roll_number = ?').get(String(rollNumber).toUpperCase()));
  }

  async findStudentByEmail(email) {
    return this._mapStudent(this.db.prepare('SELECT * FROM students WHERE email = ?').get(String(email).toLowerCase()));
  }

  async listStudents({ search = '' } = {}) {
    if (search) {
      const q = `%${search.trim().toLowerCase()}%`;
      return this.db
        .prepare('SELECT * FROM students WHERE lower(roll_number) LIKE ? OR lower(full_name) LIKE ? OR lower(email) LIKE ? ORDER BY created_at DESC')
        .all(q, q, q)
        .map((r) => this._mapStudent(r));
    }
    return this.db.prepare('SELECT * FROM students ORDER BY created_at DESC').all().map((r) => this._mapStudent(r));
  }

  async createStudent(data) {
    const id = genId();
    const now = nowIso();
    this.db
      .prepare(
        `INSERT INTO students (id, roll_number, full_name, email, phone, department_id, batch_year, password_hash, token_version, is_active, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, 1, ?, ?)`
      )
      .run(id, data.rollNumber.toUpperCase(), data.fullName, data.email.toLowerCase(), data.phone || '', data.departmentId, data.batchYear, data.passwordHash, now, now);
    return this.findStudentById(id);
  }

  async updateStudent(id, updates) {
    const existing = await this.findStudentById(id);
    if (!existing) return null;
    const now = nowIso();
    this.db
      .prepare(
        `UPDATE students SET full_name = ?, email = ?, phone = ?, department_id = ?, batch_year = ?, password_hash = ?, token_version = ?, is_active = ?, last_login_at = ?, updated_at = ? WHERE id = ?`
      )
      .run(
        updates.fullName ?? existing.fullName,
        (updates.email ?? existing.email).toLowerCase(),
        updates.phone ?? existing.phone,
        updates.departmentId ?? existing.departmentId,
        updates.batchYear ?? existing.batchYear,
        updates.passwordHash ?? existing.passwordHash,
        updates.tokenVersion ?? existing.tokenVersion,
        (updates.isActive ?? existing.isActive) ? 1 : 0,
        updates.lastLoginAt !== undefined ? updates.lastLoginAt : existing.lastLoginAt,
        now,
        id
      );
    return this.findStudentById(id);
  }

  // Admins
  async countAdmins() {
    return this.db.prepare('SELECT COUNT(*) AS cnt FROM admins').get().cnt;
  }

  async findAdminById(id) {
    return this._mapAdmin(this.db.prepare('SELECT * FROM admins WHERE id = ?').get(id));
  }

  async findAdminByUsername(username) {
    return this._mapAdmin(this.db.prepare('SELECT * FROM admins WHERE username = ? LIMIT 1').get(String(username).toUpperCase()));
  }

  async findAdminsByUsername(username) {
    return this.db
      .prepare('SELECT * FROM admins WHERE username = ? ORDER BY created_at ASC')
      .all(String(username).toUpperCase())
      .map((r) => this._mapAdmin(r));
  }

  async findAdminByEmail(email) {
    return this._mapAdmin(this.db.prepare('SELECT * FROM admins WHERE email = ?').get(String(email).toLowerCase()));
  }

  async listAdmins({ activeOnly = false } = {}) {
    const sql = activeOnly
      ? 'SELECT * FROM admins WHERE is_active = 1 ORDER BY created_at ASC'
      : 'SELECT * FROM admins ORDER BY created_at ASC';
    return this.db.prepare(sql).all().map((r) => this._mapAdmin(r));
  }

  async createAdmin(data) {
    const id = genId();
    const now = nowIso();
    this.db
      .prepare(
        `INSERT INTO admins (id, username, full_name, email, designation, department_id, role, password_hash, token_version, is_active, created_by_admin_id, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, 1, ?, ?, ?)`
      )
      .run(
        id,
        data.username.toUpperCase(),
        data.fullName,
        data.email.toLowerCase(),
        data.designation || 'Administrator',
        data.departmentId || null,
        data.role || 'admin',
        data.passwordHash,
        data.createdByAdminId || null,
        now,
        now
      );
    return this.findAdminById(id);
  }

  async updateAdmin(id, updates) {
    const existing = await this.findAdminById(id);
    if (!existing) return null;
    const now = nowIso();
    this.db
      .prepare(
        `UPDATE admins SET full_name = ?, email = ?, designation = ?, department_id = ?, role = ?, password_hash = ?, token_version = ?, is_active = ?, last_login_at = ?, updated_at = ? WHERE id = ?`
      )
      .run(
        updates.fullName ?? existing.fullName,
        (updates.email ?? existing.email).toLowerCase(),
        updates.designation ?? existing.designation,
        updates.departmentId !== undefined ? updates.departmentId : existing.departmentId,
        updates.role ?? existing.role,
        updates.passwordHash ?? existing.passwordHash,
        updates.tokenVersion ?? existing.tokenVersion,
        (updates.isActive ?? existing.isActive) ? 1 : 0,
        updates.lastLoginAt !== undefined ? updates.lastLoginAt : existing.lastLoginAt,
        now,
        id
      );
    return this.findAdminById(id);
  }

  // Complaints
  async createComplaint(data) {
    const id = genId();
    const now = nowIso();
    this.db
      .prepare(
        `INSERT INTO complaints (
          id, complaint_code, student_id, is_anonymous, title, description, category,
          department_id, assigned_department_id, location, status, resolution_details, rejection_reason,
          attachment_id, attachment_stored_name, attachment_original_name, attachment_mime_type, attachment_size,
          created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', '', ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        id,
        data.complaintCode,
        data.studentId,
        data.isAnonymous ? 1 : 0,
        data.title,
        data.description,
        data.category,
        data.departmentId,
        data.assignedDepartmentId || null,
        data.location,
        data.status || 'Submitted',
        data.attachmentId || null,
        data.attachmentStoredName || null,
        data.attachmentOriginalName || null,
        data.attachmentMimeType || null,
        data.attachmentSize || 0,
        now,
        now
      );
    return this.findComplaintById(id);
  }

  async findComplaintById(id) {
    return this._mapComplaint(this.db.prepare('SELECT * FROM complaints WHERE id = ?').get(id));
  }

  async findComplaintByAttachmentId(attachmentId) {
    return this._mapComplaint(this.db.prepare('SELECT * FROM complaints WHERE attachment_id = ?').get(attachmentId));
  }

  async listComplaints({ studentId, status, category, departmentId, assignedDepartmentId, isAnonymous, search, fromDate, toDate } = {}) {
    const clauses = [];
    const params = [];
    if (studentId) {
      clauses.push('student_id = ?');
      params.push(studentId);
    }
    if (status) {
      clauses.push('status = ?');
      params.push(status);
    }
    if (category) {
      clauses.push('category = ?');
      params.push(category);
    }
    if (departmentId) {
      clauses.push('(department_id = ? OR assigned_department_id = ?)');
      params.push(departmentId, departmentId);
    }
    if (assignedDepartmentId) {
      clauses.push('assigned_department_id = ?');
      params.push(assignedDepartmentId);
    }
    if (isAnonymous === true || isAnonymous === false) {
      clauses.push('is_anonymous = ?');
      params.push(isAnonymous ? 1 : 0);
    }
    if (fromDate) {
      clauses.push('created_at >= ?');
      params.push(fromDate);
    }
    if (toDate) {
      clauses.push('created_at <= ?');
      params.push(toDate);
    }
    if (search && search.trim()) {
      const q = `%${search.trim().toLowerCase()}%`;
      clauses.push('(lower(complaint_code) LIKE ? OR lower(title) LIKE ? OR lower(description) LIKE ? OR lower(location) LIKE ? OR lower(category) LIKE ?)');
      params.push(q, q, q, q, q);
    }
    const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
    return this.db
      .prepare(`SELECT * FROM complaints ${where} ORDER BY created_at DESC`)
      .all(...params)
      .map((r) => this._mapComplaint(r));
  }

  async updateComplaint(id, updates) {
    const existing = await this.findComplaintById(id);
    if (!existing) return null;
    const now = nowIso();
    this.db
      .prepare(
        `UPDATE complaints SET
          assigned_department_id = ?,
          status = ?,
          resolution_details = ?,
          rejection_reason = ?,
          updated_at = ?
         WHERE id = ?`
      )
      .run(
        updates.assignedDepartmentId !== undefined ? updates.assignedDepartmentId : existing.assignedDepartmentId,
        updates.status ?? existing.status,
        updates.resolutionDetails !== undefined ? updates.resolutionDetails : existing.resolutionDetails,
        updates.rejectionReason !== undefined ? updates.rejectionReason : existing.rejectionReason,
        now,
        id
      );
    return this.findComplaintById(id);
  }

  // Complaint Status History
  async addComplaintStatusHistory(data) {
    const id = genId();
    const now = nowIso();
    this.db
      .prepare(
        `INSERT INTO complaint_status_history (id, complaint_id, from_status, to_status, note, changed_by_id, changed_by_role, changed_by_name, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(id, data.complaintId, data.fromStatus || null, data.toStatus, data.note || '', data.changedById, data.changedByRole, data.changedByName, now);
    return this._mapHistory(this.db.prepare('SELECT * FROM complaint_status_history WHERE id = ?').get(id));
  }

  async listComplaintStatusHistory(complaintId) {
    return this.db
      .prepare('SELECT * FROM complaint_status_history WHERE complaint_id = ? ORDER BY created_at ASC')
      .all(complaintId)
      .map((r) => this._mapHistory(r));
  }

  // Responses
  async addResponse(data) {
    const id = genId();
    const now = nowIso();
    this.db
      .prepare(
        `INSERT INTO responses (id, complaint_id, author_id, author_role, author_name, message, is_internal_note, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(id, data.complaintId, data.authorId, data.authorRole, data.authorName, data.message, data.isInternalNote ? 1 : 0, now, now);
    return this._mapResponse(this.db.prepare('SELECT * FROM responses WHERE id = ?').get(id));
  }

  async listResponses(complaintId, { includeInternal = false } = {}) {
    const sql = includeInternal
      ? 'SELECT * FROM responses WHERE complaint_id = ? ORDER BY created_at ASC'
      : 'SELECT * FROM responses WHERE complaint_id = ? AND is_internal_note = 0 ORDER BY created_at ASC';
    return this.db.prepare(sql).all(complaintId).map((r) => this._mapResponse(r));
  }

  // Feedback
  async createFeedback(data) {
    const id = genId();
    const now = nowIso();
    this.db
      .prepare(
        `INSERT INTO feedback (id, feedback_code, student_id, is_anonymous, title, message, category, status, admin_reply, replied_by_admin_id, replied_by_admin_name, replied_at, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'Submitted', '', NULL, '', NULL, ?, ?)`
      )
      .run(id, data.feedbackCode, data.studentId, data.isAnonymous ? 1 : 0, data.title, data.message, data.category, now, now);
    return this.findFeedbackById(id);
  }

  async findFeedbackById(id) {
    return this._mapFeedback(this.db.prepare('SELECT * FROM feedback WHERE id = ?').get(id));
  }

  async listFeedback({ studentId, category, status, isAnonymous, search } = {}) {
    const clauses = [];
    const params = [];
    if (studentId) {
      clauses.push('student_id = ?');
      params.push(studentId);
    }
    if (category) {
      clauses.push('category = ?');
      params.push(category);
    }
    if (status) {
      clauses.push('status = ?');
      params.push(status);
    }
    if (isAnonymous === true || isAnonymous === false) {
      clauses.push('is_anonymous = ?');
      params.push(isAnonymous ? 1 : 0);
    }
    if (search && search.trim()) {
      const q = `%${search.trim().toLowerCase()}%`;
      clauses.push('(lower(feedback_code) LIKE ? OR lower(title) LIKE ? OR lower(message) LIKE ? OR lower(category) LIKE ?)');
      params.push(q, q, q, q);
    }
    const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
    return this.db
      .prepare(`SELECT * FROM feedback ${where} ORDER BY created_at DESC`)
      .all(...params)
      .map((r) => this._mapFeedback(r));
  }

  async updateFeedback(id, updates) {
    const existing = await this.findFeedbackById(id);
    if (!existing) return null;
    const now = nowIso();
    this.db
      .prepare(
        `UPDATE feedback SET status = ?, admin_reply = ?, replied_by_admin_id = ?, replied_by_admin_name = ?, replied_at = ?, updated_at = ? WHERE id = ?`
      )
      .run(
        updates.status ?? existing.status,
        updates.adminReply !== undefined ? updates.adminReply : existing.adminReply,
        updates.repliedByAdminId !== undefined ? updates.repliedByAdminId : existing.repliedByAdminId,
        updates.repliedByAdminName !== undefined ? updates.repliedByAdminName : existing.repliedByAdminName,
        updates.repliedAt !== undefined ? updates.repliedAt : existing.repliedAt,
        now,
        id
      );
    return this.findFeedbackById(id);
  }

  // Notifications
  async createNotification(data) {
    const id = genId();
    const now = nowIso();
    this.db
      .prepare(
        `INSERT INTO notifications (id, recipient_id, recipient_role, type, title, message, related_entity_type, related_entity_id, is_read, email_sent, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`
      )
      .run(
        id,
        data.recipientId,
        data.recipientRole,
        data.type,
        data.title,
        data.message,
        data.relatedEntityType || 'system',
        data.relatedEntityId || null,
        data.emailSent ? 1 : 0,
        now
      );
    return this._mapNotification(this.db.prepare('SELECT * FROM notifications WHERE id = ?').get(id));
  }

  async listNotifications(recipientId, recipientRole, { limit = 50 } = {}) {
    return this.db
      .prepare('SELECT * FROM notifications WHERE recipient_id = ? AND recipient_role = ? ORDER BY created_at DESC LIMIT ?')
      .all(recipientId, recipientRole, limit)
      .map((r) => this._mapNotification(r));
  }

  async countUnreadNotifications(recipientId, recipientRole) {
    return this.db
      .prepare('SELECT COUNT(*) AS cnt FROM notifications WHERE recipient_id = ? AND recipient_role = ? AND is_read = 0')
      .get(recipientId, recipientRole).cnt;
  }

  async markNotificationRead(id, recipientId, recipientRole) {
    const info = this.db
      .prepare('UPDATE notifications SET is_read = 1 WHERE id = ? AND recipient_id = ? AND recipient_role = ?')
      .run(id, recipientId, recipientRole);
    return info.changes > 0;
  }

  async markAllNotificationsRead(recipientId, recipientRole) {
    this.db
      .prepare('UPDATE notifications SET is_read = 1 WHERE recipient_id = ? AND recipient_role = ? AND is_read = 0')
      .run(recipientId, recipientRole);
  }

  // Audit Logs
  async createAuditLog(data) {
    const id = genId();
    const now = nowIso();
    this.db
      .prepare(
        `INSERT INTO audit_logs (id, actor_id, actor_role, actor_username, action, target_type, target_id, details_json, ip_address, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        id,
        data.actorId,
        data.actorRole,
        data.actorUsername,
        data.action,
        data.targetType,
        data.targetId || null,
        JSON.stringify(data.details || {}),
        data.ipAddress || '',
        now
      );
    return this._mapAuditLog(this.db.prepare('SELECT * FROM audit_logs WHERE id = ?').get(id));
  }

  async listAuditLogs({ action, limit = 100 } = {}) {
    if (action) {
      return this.db
        .prepare('SELECT * FROM audit_logs WHERE action = ? ORDER BY created_at DESC LIMIT ?')
        .all(action, limit)
        .map((r) => this._mapAuditLog(r));
    }
    return this.db.prepare('SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT ?').all(limit).map((r) => this._mapAuditLog(r));
  }

  // Password Reset Tokens
  async createPasswordResetToken(data) {
    const id = genId();
    const now = nowIso();
    this.db
      .prepare(
        `INSERT INTO password_reset_tokens (id, account_id, account_role, token_hash, expires_at, used_at, created_at)
         VALUES (?, ?, ?, ?, ?, NULL, ?)`
      )
      .run(id, data.accountId, data.accountRole, data.tokenHash, data.expiresAt, now);
    return { id, ...data, usedAt: null, createdAt: now };
  }

  async findValidPasswordResetToken(tokenHash) {
    const row = this.db
      .prepare('SELECT * FROM password_reset_tokens WHERE token_hash = ? AND used_at IS NULL ORDER BY created_at DESC LIMIT 1')
      .get(tokenHash);
    if (!row) return null;
    if (new Date(row.expires_at).getTime() < Date.now()) return null;
    return {
      id: row.id,
      accountId: row.account_id,
      accountRole: row.account_role,
      tokenHash: row.token_hash,
      expiresAt: row.expires_at,
      usedAt: row.used_at,
      createdAt: row.created_at,
    };
  }

  async markPasswordResetTokenUsed(id) {
    this.db.prepare('UPDATE password_reset_tokens SET used_at = ? WHERE id = ?').run(nowIso(), id);
  }

  // Login Lockouts
  async getLoginLockout(lockKey) {
    const row = this.db.prepare('SELECT * FROM login_lockouts WHERE lock_key = ?').get(lockKey);
    if (!row) return null;
    if (row.locked_until && new Date(row.locked_until).getTime() <= Date.now()) {
      this.db.prepare('DELETE FROM login_lockouts WHERE lock_key = ?').run(lockKey);
      return null;
    }
    return {
      lockKey: row.lock_key,
      failedAttempts: row.failed_attempts,
      lockedUntil: row.locked_until,
      updatedAt: row.updated_at,
    };
  }

  async recordFailedLoginAttempt(lockKey, { maxAttempts = 5, lockoutMinutes = 15 } = {}) {
    const existing = await this.getLoginLockout(lockKey);
    const failedAttempts = (existing ? existing.failedAttempts : 0) + 1;
    const lockedUntil =
      failedAttempts >= maxAttempts
        ? new Date(Date.now() + lockoutMinutes * 60 * 1000).toISOString()
        : null;
    const now = nowIso();
    this.db
      .prepare(
        `INSERT INTO login_lockouts (lock_key, failed_attempts, locked_until, updated_at)
         VALUES (?, ?, ?, ?)
         ON CONFLICT(lock_key) DO UPDATE SET
           failed_attempts = excluded.failed_attempts,
           locked_until = excluded.locked_until,
           updated_at = excluded.updated_at`
      )
      .run(lockKey, failedAttempts, lockedUntil, now);
    return { lockKey, failedAttempts, lockedUntil, updatedAt: now };
  }

  async clearLoginLockout(lockKey) {
    this.db.prepare('DELETE FROM login_lockouts WHERE lock_key = ?').run(lockKey);
  }

  _mapFeedbackForm(r) {
    if (!r) return null;
    let questions = [];
    let targetStudentIds = [];
    try { questions = JSON.parse(r.questions_json || '[]'); } catch { questions = []; }
    try { targetStudentIds = JSON.parse(r.target_student_ids_json || '[]'); } catch { targetStudentIds = []; }
    return {
      id: r.id,
      formCode: r.form_code,
      title: r.title,
      description: r.description,
      category: r.category,
      questions,
      targetType: r.target_type,
      targetDepartmentId: r.target_department_id,
      targetStudentIds,
      allowAnonymous: parseBool(r.allow_anonymous),
      isActive: parseBool(r.is_active),
      createdByAdminId: r.created_by_admin_id,
      createdByAdminName: r.created_by_admin_name,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    };
  }

  _mapFeedbackFormResponse(r) {
    if (!r) return null;
    let answers = {};
    try { answers = JSON.parse(r.answers_json || '{}'); } catch { answers = {}; }
    return {
      id: r.id,
      formId: r.form_id,
      studentId: r.student_id,
      isAnonymous: parseBool(r.is_anonymous),
      answers,
      createdAt: r.created_at,
    };
  }

  // Feedback Forms
  async createFeedbackForm(data) {
    const id = genId();
    const now = nowIso();
    this.db
      .prepare(
        `INSERT INTO feedback_forms (
          id, form_code, title, description, category, questions_json,
          target_type, target_department_id, target_student_ids_json,
          allow_anonymous, is_active, created_by_admin_id, created_by_admin_name,
          created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?)`
      )
      .run(
        id,
        data.formCode,
        data.title,
        data.description || '',
        data.category,
        JSON.stringify(data.questions || []),
        data.targetType,
        data.targetDepartmentId || null,
        JSON.stringify(data.targetStudentIds || []),
        data.allowAnonymous === false ? 0 : 1,
        data.createdByAdminId,
        data.createdByAdminName,
        now,
        now
      );
    return this.findFeedbackFormById(id);
  }

  async findFeedbackFormById(id) {
    return this._mapFeedbackForm(this.db.prepare('SELECT * FROM feedback_forms WHERE id = ?').get(id));
  }

  async listFeedbackForms() {
    return this.db
      .prepare('SELECT * FROM feedback_forms ORDER BY created_at DESC')
      .all()
      .map((r) => this._mapFeedbackForm(r));
  }

  async updateFeedbackForm(id, updates) {
    const existing = await this.findFeedbackFormById(id);
    if (!existing) return null;
    const now = nowIso();
    this.db
      .prepare('UPDATE feedback_forms SET is_active = ?, updated_at = ? WHERE id = ?')
      .run((updates.isActive ?? existing.isActive) ? 1 : 0, now, id);
    return this.findFeedbackFormById(id);
  }

  async createFeedbackFormResponse(data) {
    const id = genId();
    const now = nowIso();
    this.db
      .prepare(
        `INSERT INTO feedback_form_responses (id, form_id, student_id, is_anonymous, answers_json, created_at)
         VALUES (?, ?, ?, ?, ?, ?)`
      )
      .run(id, data.formId, data.studentId, data.isAnonymous ? 1 : 0, JSON.stringify(data.answers || {}), now);
    return this._mapFeedbackFormResponse(this.db.prepare('SELECT * FROM feedback_form_responses WHERE id = ?').get(id));
  }

  async findFeedbackFormResponseByFormAndStudent(formId, studentId) {
    return this._mapFeedbackFormResponse(
      this.db.prepare('SELECT * FROM feedback_form_responses WHERE form_id = ? AND student_id = ?').get(formId, studentId)
    );
  }

  async listFeedbackFormResponses(formId) {
    return this.db
      .prepare('SELECT * FROM feedback_form_responses WHERE form_id = ? ORDER BY created_at DESC')
      .all(formId)
      .map((r) => this._mapFeedbackFormResponse(r));
  }

  async countFeedbackFormResponses(formId) {
    return this.db.prepare('SELECT COUNT(*) AS cnt FROM feedback_form_responses WHERE form_id = ?').get(formId).cnt;
  }

  async deleteFeedbackForm(id) {
    return this.runInTransaction(async () => {
      const existing = await this.findFeedbackFormById(id);
      if (!existing) return null;
      this.db.prepare('DELETE FROM feedback_form_responses WHERE form_id = ?').run(id);
      this.db
        .prepare("DELETE FROM notifications WHERE related_entity_type = 'feedback_form' AND related_entity_id = ?")
        .run(id);
      this.db.prepare('DELETE FROM feedback_forms WHERE id = ?').run(id);
      return existing;
    });
  }
}

module.exports = SqliteAdapter;
