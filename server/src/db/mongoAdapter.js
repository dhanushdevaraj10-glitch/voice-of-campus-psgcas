const mongoose = require('mongoose');
const models = require('../models/mongoose');

function toPlain(doc) {
  if (!doc) return null;
  const obj = typeof doc.toObject === 'function' ? doc.toObject() : { ...doc };
  obj.id = String(obj._id);
  delete obj._id;
  delete obj.__v;
  if (obj.createdAt instanceof Date) obj.createdAt = obj.createdAt.toISOString();
  if (obj.updatedAt instanceof Date) obj.updatedAt = obj.updatedAt.toISOString();
  if (obj.lastLoginAt instanceof Date) obj.lastLoginAt = obj.lastLoginAt.toISOString();
  if (obj.repliedAt instanceof Date) obj.repliedAt = obj.repliedAt.toISOString();
  return obj;
}

class MongoAdapter {
  constructor(uri) {
    this.uri = uri;
  }

  async connect() {
    await mongoose.connect(this.uri);
  }

  async close() {
    await mongoose.disconnect();
  }

  async nextSequence(name) {
    const doc = await models.Counter.findByIdAndUpdate(
      name,
      { $inc: { seq: 1 } },
      { new: true, upsert: true }
    );
    return doc.seq;
  }

  // Departments
  async countDepartments() {
    return models.Department.countDocuments();
  }

  async listDepartments({ activeOnly = false } = {}) {
    const filter = activeOnly ? { isActive: true } : {};
    const docs = await models.Department.find(filter).sort({ name: 1 });
    return docs.map(toPlain);
  }

  async findDepartmentById(id) {
    if (!mongoose.Types.ObjectId.isValid(id)) return null;
    return toPlain(await models.Department.findById(id));
  }

  async findDepartmentByCode(code) {
    return toPlain(await models.Department.findOne({ code: String(code).toUpperCase() }));
  }

  async createDepartment(data) {
    const doc = await models.Department.create({
      code: data.code.toUpperCase(),
      name: data.name,
      category: data.category || 'Academic',
      headName: data.headName || '',
      email: data.email || '',
      isActive: data.isActive !== false,
    });
    return toPlain(doc);
  }

  async updateDepartment(id, updates) {
    if (!mongoose.Types.ObjectId.isValid(id)) return null;
    const doc = await models.Department.findByIdAndUpdate(id, updates, { new: true });
    return toPlain(doc);
  }

  // Students
  async findStudentById(id) {
    if (!mongoose.Types.ObjectId.isValid(id)) return null;
    return toPlain(await models.Student.findById(id));
  }

  async findStudentByRollNumber(rollNumber) {
    return toPlain(await models.Student.findOne({ rollNumber: String(rollNumber).toUpperCase() }));
  }

  async findStudentByEmail(email) {
    return toPlain(await models.Student.findOne({ email: String(email).toLowerCase() }));
  }

  async listStudents({ search = '' } = {}) {
    const filter = search
      ? {
          $or: [
            { rollNumber: new RegExp(search.trim(), 'i') },
            { fullName: new RegExp(search.trim(), 'i') },
            { email: new RegExp(search.trim(), 'i') },
          ],
        }
      : {};
    const docs = await models.Student.find(filter).sort({ createdAt: -1 });
    return docs.map(toPlain);
  }

  async createStudent(data) {
    const doc = await models.Student.create(data);
    return toPlain(doc);
  }

  async updateStudent(id, updates) {
    if (!mongoose.Types.ObjectId.isValid(id)) return null;
    const doc = await models.Student.findByIdAndUpdate(id, updates, { new: true });
    return toPlain(doc);
  }

  // Admins
  async countAdmins() {
    return models.Admin.countDocuments();
  }

  async findAdminById(id) {
    if (!mongoose.Types.ObjectId.isValid(id)) return null;
    return toPlain(await models.Admin.findById(id));
  }

  async findAdminByUsername(username) {
    return toPlain(await models.Admin.findOne({ username: String(username).toUpperCase() }));
  }

  async findAdminsByUsername(username) {
    const docs = await models.Admin.find({ username: String(username).toUpperCase() }).sort({ createdAt: 1 });
    return docs.map(toPlain);
  }

  async findAdminByEmail(email) {
    return toPlain(await models.Admin.findOne({ email: String(email).toLowerCase() }));
  }

  async listAdmins({ activeOnly = false } = {}) {
    const filter = activeOnly ? { isActive: true } : {};
    const docs = await models.Admin.find(filter).sort({ createdAt: 1 });
    return docs.map(toPlain);
  }

  async createAdmin(data) {
    const doc = await models.Admin.create(data);
    return toPlain(doc);
  }

  async updateAdmin(id, updates) {
    if (!mongoose.Types.ObjectId.isValid(id)) return null;
    const doc = await models.Admin.findByIdAndUpdate(id, updates, { new: true });
    return toPlain(doc);
  }

  // Complaints
  async createComplaint(data) {
    const doc = await models.Complaint.create(data);
    return toPlain(doc);
  }

  async findComplaintById(id) {
    if (!mongoose.Types.ObjectId.isValid(id)) return null;
    return toPlain(await models.Complaint.findById(id));
  }

  async findComplaintByAttachmentId(attachmentId) {
    return toPlain(await models.Complaint.findOne({ attachmentId }));
  }

  async listComplaints({ studentId, status, category, departmentId, assignedDepartmentId, isAnonymous, search, fromDate, toDate } = {}) {
    const filter = {};
    if (studentId) filter.studentId = studentId;
    if (status) filter.status = status;
    if (category) filter.category = category;
    if (departmentId) filter.$or = [{ departmentId }, { assignedDepartmentId: departmentId }];
    if (assignedDepartmentId) filter.assignedDepartmentId = assignedDepartmentId;
    if (isAnonymous === true || isAnonymous === false) filter.isAnonymous = isAnonymous;
    if (fromDate || toDate) {
      filter.createdAt = {};
      if (fromDate) filter.createdAt.$gte = new Date(fromDate);
      if (toDate) filter.createdAt.$lte = new Date(toDate);
    }
    if (search && search.trim()) {
      const rx = new RegExp(search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      filter.$and = [
        ...(filter.$and || []),
        { $or: [{ complaintCode: rx }, { title: rx }, { description: rx }, { location: rx }, { category: rx }] },
      ];
    }
    const docs = await models.Complaint.find(filter).sort({ createdAt: -1 });
    return docs.map(toPlain);
  }

  async updateComplaint(id, updates) {
    if (!mongoose.Types.ObjectId.isValid(id)) return null;
    const doc = await models.Complaint.findByIdAndUpdate(id, updates, { new: true });
    return toPlain(doc);
  }

  // History
  async addComplaintStatusHistory(data) {
    const doc = await models.ComplaintStatusHistory.create(data);
    return toPlain(doc);
  }

  async listComplaintStatusHistory(complaintId) {
    const docs = await models.ComplaintStatusHistory.find({ complaintId }).sort({ createdAt: 1 });
    return docs.map(toPlain);
  }

  // Responses
  async addResponse(data) {
    const doc = await models.Response.create(data);
    return toPlain(doc);
  }

  async listResponses(complaintId, { includeInternal = false } = {}) {
    const filter = includeInternal ? { complaintId } : { complaintId, isInternalNote: false };
    const docs = await models.Response.find(filter).sort({ createdAt: 1 });
    return docs.map(toPlain);
  }

  // Feedback
  async createFeedback(data) {
    const doc = await models.Feedback.create(data);
    return toPlain(doc);
  }

  async findFeedbackById(id) {
    if (!mongoose.Types.ObjectId.isValid(id)) return null;
    return toPlain(await models.Feedback.findById(id));
  }

  async listFeedback({ studentId, category, status, isAnonymous, search } = {}) {
    const filter = {};
    if (studentId) filter.studentId = studentId;
    if (category) filter.category = category;
    if (status) filter.status = status;
    if (isAnonymous === true || isAnonymous === false) filter.isAnonymous = isAnonymous;
    if (search && search.trim()) {
      const rx = new RegExp(search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      filter.$or = [{ feedbackCode: rx }, { title: rx }, { message: rx }, { category: rx }];
    }
    const docs = await models.Feedback.find(filter).sort({ createdAt: -1 });
    return docs.map(toPlain);
  }

  async updateFeedback(id, updates) {
    if (!mongoose.Types.ObjectId.isValid(id)) return null;
    const doc = await models.Feedback.findByIdAndUpdate(id, updates, { new: true });
    return toPlain(doc);
  }

  // Notifications
  async createNotification(data) {
    const doc = await models.Notification.create(data);
    return toPlain(doc);
  }

  async listNotifications(recipientId, recipientRole, { limit = 50 } = {}) {
    const docs = await models.Notification.find({ recipientId, recipientRole }).sort({ createdAt: -1 }).limit(limit);
    return docs.map(toPlain);
  }

  async countUnreadNotifications(recipientId, recipientRole) {
    return models.Notification.countDocuments({ recipientId, recipientRole, isRead: false });
  }

  async markNotificationRead(id, recipientId, recipientRole) {
    if (!mongoose.Types.ObjectId.isValid(id)) return false;
    const res = await models.Notification.updateOne({ _id: id, recipientId, recipientRole }, { isRead: true });
    return res.modifiedCount > 0;
  }

  async markAllNotificationsRead(recipientId, recipientRole) {
    await models.Notification.updateMany({ recipientId, recipientRole, isRead: false }, { isRead: true });
  }

  // Audit Logs
  async createAuditLog(data) {
    const doc = await models.AuditLog.create(data);
    return toPlain(doc);
  }

  async listAuditLogs({ action, limit = 100 } = {}) {
    const filter = action ? { action } : {};
    const docs = await models.AuditLog.find(filter).sort({ createdAt: -1 }).limit(limit);
    return docs.map(toPlain);
  }

  // Password Reset
  async createPasswordResetToken(data) {
    const doc = await models.PasswordResetToken.create(data);
    return toPlain(doc);
  }

  async findValidPasswordResetToken(tokenHash) {
    const doc = await models.PasswordResetToken.findOne({
      tokenHash,
      usedAt: null,
      expiresAt: { $gt: new Date() },
    }).sort({ createdAt: -1 });
    return toPlain(doc);
  }

  async markPasswordResetTokenUsed(id) {
    if (!mongoose.Types.ObjectId.isValid(id)) return;
    await models.PasswordResetToken.findByIdAndUpdate(id, { usedAt: new Date() });
  }

  // Login Lockouts
  async getLoginLockout(lockKey) {
    const doc = await models.LoginLockout.findOne({ lockKey });
    if (!doc) return null;
    if (doc.lockedUntil && doc.lockedUntil.getTime() <= Date.now()) {
      await models.LoginLockout.deleteOne({ lockKey });
      return null;
    }
    return {
      lockKey: doc.lockKey,
      failedAttempts: doc.failedAttempts,
      lockedUntil: doc.lockedUntil ? doc.lockedUntil.toISOString() : null,
      updatedAt: doc.updatedAt.toISOString(),
    };
  }

  async recordFailedLoginAttempt(lockKey, { maxAttempts = 5, lockoutMinutes = 15 } = {}) {
    const existing = await this.getLoginLockout(lockKey);
    const failedAttempts = (existing ? existing.failedAttempts : 0) + 1;
    const lockedUntil =
      failedAttempts >= maxAttempts
        ? new Date(Date.now() + lockoutMinutes * 60 * 1000)
        : null;
    const doc = await models.LoginLockout.findOneAndUpdate(
      { lockKey },
      { failedAttempts, lockedUntil },
      { new: true, upsert: true }
    );
    return {
      lockKey: doc.lockKey,
      failedAttempts: doc.failedAttempts,
      lockedUntil: doc.lockedUntil ? doc.lockedUntil.toISOString() : null,
      updatedAt: doc.updatedAt.toISOString(),
    };
  }

  async clearLoginLockout(lockKey) {
    await models.LoginLockout.deleteOne({ lockKey });
  }

  // Feedback Forms
  async createFeedbackForm(data) {
    const doc = await models.FeedbackForm.create(data);
    return toPlain(doc);
  }

  async findFeedbackFormById(id) {
    if (!mongoose.Types.ObjectId.isValid(id)) return null;
    return toPlain(await models.FeedbackForm.findById(id));
  }

  async listFeedbackForms() {
    const docs = await models.FeedbackForm.find().sort({ createdAt: -1 });
    return docs.map(toPlain);
  }

  async updateFeedbackForm(id, updates) {
    if (!mongoose.Types.ObjectId.isValid(id)) return null;
    const doc = await models.FeedbackForm.findByIdAndUpdate(id, updates, { new: true });
    return toPlain(doc);
  }

  async createFeedbackFormResponse(data) {
    const doc = await models.FeedbackFormResponse.create(data);
    return toPlain(doc);
  }

  async findFeedbackFormResponseByFormAndStudent(formId, studentId) {
    return toPlain(await models.FeedbackFormResponse.findOne({ formId, studentId }));
  }

  async listFeedbackFormResponses(formId) {
    const docs = await models.FeedbackFormResponse.find({ formId }).sort({ createdAt: -1 });
    return docs.map(toPlain);
  }

  async countFeedbackFormResponses(formId) {
    return models.FeedbackFormResponse.countDocuments({ formId });
  }

  async deleteFeedbackForm(id) {
    const doc = await models.FeedbackForm.findByIdAndDelete(id);
    if (!doc) return null;
    await models.FeedbackFormResponse.deleteMany({ formId: id });
    await models.Notification.deleteMany({ relatedEntityType: 'feedback_form', relatedEntityId: id });
    return toPlain(doc);
  }

  async runInTransaction(fn) {
    return fn();
  }
}

module.exports = MongoAdapter;
