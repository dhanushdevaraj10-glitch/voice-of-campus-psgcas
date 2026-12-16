const mongoose = require('mongoose');

const studentSchema = new mongoose.Schema(
  {
    rollNumber: { type: String, required: true, unique: true, uppercase: true, trim: true, index: true },
    fullName: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    phone: { type: String, default: '', trim: true },
    departmentId: { type: String, required: true, index: true },
    batchYear: { type: String, required: true, trim: true },
    passwordHash: { type: String, required: true },
    tokenVersion: { type: Number, default: 1 },
    isActive: { type: Boolean, default: true },
    lastLoginAt: { type: Date, default: null },
  },
  { timestamps: true }
);

const adminSchema = new mongoose.Schema(
  {
    username: { type: String, required: true, default: 'PSGCAS', uppercase: true, trim: true, index: true },
    fullName: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    designation: { type: String, default: 'Administrator', trim: true },
    departmentId: { type: String, default: null },
    role: { type: String, enum: ['super_admin', 'admin', 'department_admin'], default: 'admin' },
    passwordHash: { type: String, required: true },
    tokenVersion: { type: Number, default: 1 },
    isActive: { type: Boolean, default: true },
    createdByAdminId: { type: String, default: null },
    lastLoginAt: { type: Date, default: null },
  },
  { timestamps: true }
);

const departmentSchema = new mongoose.Schema(
  {
    code: { type: String, required: true, unique: true, uppercase: true, trim: true },
    name: { type: String, required: true, trim: true },
    category: { type: String, enum: ['Academic', 'Administrative', 'Facility'], default: 'Academic' },
    headName: { type: String, default: '', trim: true },
    email: { type: String, default: '', trim: true },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

const complaintSchema = new mongoose.Schema(
  {
    complaintCode: { type: String, required: true, unique: true, index: true },
    studentId: { type: String, required: true, index: true },
    isAnonymous: { type: Boolean, default: false },
    title: { type: String, required: true, trim: true },
    description: { type: String, required: true, trim: true },
    category: { type: String, required: true, index: true },
    departmentId: { type: String, required: true, index: true },
    assignedDepartmentId: { type: String, default: null, index: true },
    location: { type: String, required: true, trim: true },
    status: {
      type: String,
      enum: ['Submitted', 'Under Review', 'Assigned', 'In Progress', 'Resolved', 'Reopened', 'Closed', 'Rejected'],
      default: 'Submitted',
      index: true,
    },
    resolutionDetails: { type: String, default: '' },
    rejectionReason: { type: String, default: '' },
    attachmentId: { type: String, default: null },
    attachmentStoredName: { type: String, default: null },
    attachmentOriginalName: { type: String, default: null },
    attachmentMimeType: { type: String, default: null },
    attachmentSize: { type: Number, default: 0 },
  },
  { timestamps: true }
);

const feedbackSchema = new mongoose.Schema(
  {
    feedbackCode: { type: String, required: true, unique: true, index: true },
    studentId: { type: String, required: true, index: true },
    isAnonymous: { type: Boolean, default: false },
    title: { type: String, required: true, trim: true },
    message: { type: String, required: true, trim: true },
    category: { type: String, required: true, index: true },
    status: { type: String, enum: ['Submitted', 'Reviewed', 'Acknowledged'], default: 'Submitted' },
    adminReply: { type: String, default: '' },
    repliedByAdminId: { type: String, default: null },
    repliedByAdminName: { type: String, default: '' },
    repliedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

const responseSchema = new mongoose.Schema(
  {
    complaintId: { type: String, required: true, index: true },
    authorId: { type: String, required: true },
    authorRole: { type: String, enum: ['student', 'admin'], required: true },
    authorName: { type: String, required: true },
    message: { type: String, required: true, trim: true },
    isInternalNote: { type: Boolean, default: false },
  },
  { timestamps: true }
);

const complaintStatusHistorySchema = new mongoose.Schema(
  {
    complaintId: { type: String, required: true, index: true },
    fromStatus: { type: String, default: null },
    toStatus: { type: String, required: true },
    note: { type: String, default: '' },
    changedById: { type: String, required: true },
    changedByRole: { type: String, enum: ['student', 'admin', 'system'], required: true },
    changedByName: { type: String, required: true },
  },
  { timestamps: true }
);

const notificationSchema = new mongoose.Schema(
  {
    recipientId: { type: String, required: true, index: true },
    recipientRole: { type: String, enum: ['student', 'admin'], required: true, index: true },
    type: { type: String, required: true },
    title: { type: String, required: true },
    message: { type: String, required: true },
    relatedEntityType: { type: String, enum: ['complaint', 'feedback', 'feedback_form', 'system'], default: 'system' },
    relatedEntityId: { type: String, default: null },
    isRead: { type: Boolean, default: false, index: true },
    emailSent: { type: Boolean, default: false },
  },
  { timestamps: true }
);

const auditLogSchema = new mongoose.Schema(
  {
    actorId: { type: String, required: true },
    actorRole: { type: String, required: true },
    actorUsername: { type: String, required: true },
    action: { type: String, required: true, index: true },
    targetType: { type: String, required: true },
    targetId: { type: String, default: null },
    details: { type: mongoose.Schema.Types.Mixed, default: {} },
    ipAddress: { type: String, default: '' },
  },
  { timestamps: true }
);

const counterSchema = new mongoose.Schema({
  _id: { type: String, required: true },
  seq: { type: Number, default: 0 },
});

const passwordResetTokenSchema = new mongoose.Schema(
  {
    accountId: { type: String, required: true },
    accountRole: { type: String, enum: ['student', 'admin'], required: true },
    tokenHash: { type: String, required: true, index: true },
    expiresAt: { type: Date, required: true },
    usedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

const loginLockoutSchema = new mongoose.Schema(
  {
    lockKey: { type: String, required: true, unique: true, index: true },
    failedAttempts: { type: Number, default: 0 },
    lockedUntil: { type: Date, default: null },
  },
  { timestamps: true }
);

const feedbackFormSchema = new mongoose.Schema(
  {
    formCode: { type: String, required: true, unique: true, index: true },
    title: { type: String, required: true, trim: true },
    description: { type: String, default: '', trim: true },
    category: { type: String, required: true },
    questions: { type: Array, required: true, default: [] },
    targetType: { type: String, enum: ['all_students', 'department_students', 'specific_students'], required: true },
    targetDepartmentId: { type: String, default: null },
    targetStudentIds: { type: [String], default: [] },
    allowAnonymous: { type: Boolean, default: true },
    isActive: { type: Boolean, default: true },
    createdByAdminId: { type: String, required: true },
    createdByAdminName: { type: String, required: true },
  },
  { timestamps: true }
);

const feedbackFormResponseSchema = new mongoose.Schema(
  {
    formId: { type: String, required: true, index: true },
    studentId: { type: String, required: true, index: true },
    isAnonymous: { type: Boolean, default: false },
    answers: { type: mongoose.Schema.Types.Mixed, required: true, default: {} },
  },
  { timestamps: true }
);
feedbackFormResponseSchema.index({ formId: 1, studentId: 1 }, { unique: true });

module.exports = {
  Student: mongoose.models.Student || mongoose.model('Student', studentSchema),
  Admin: mongoose.models.Admin || mongoose.model('Admin', adminSchema),
  Department: mongoose.models.Department || mongoose.model('Department', departmentSchema),
  Complaint: mongoose.models.Complaint || mongoose.model('Complaint', complaintSchema),
  Feedback: mongoose.models.Feedback || mongoose.model('Feedback', feedbackSchema),
  Response: mongoose.models.Response || mongoose.model('Response', responseSchema),
  ComplaintStatusHistory: mongoose.models.ComplaintStatusHistory || mongoose.model('ComplaintStatusHistory', complaintStatusHistorySchema),
  Notification: mongoose.models.Notification || mongoose.model('Notification', notificationSchema),
  AuditLog: mongoose.models.AuditLog || mongoose.model('AuditLog', auditLogSchema),
  Counter: mongoose.models.Counter || mongoose.model('Counter', counterSchema),
  PasswordResetToken: mongoose.models.PasswordResetToken || mongoose.model('PasswordResetToken', passwordResetTokenSchema),
  LoginLockout: mongoose.models.LoginLockout || mongoose.model('LoginLockout', loginLockoutSchema),
  FeedbackForm: mongoose.models.FeedbackForm || mongoose.model('FeedbackForm', feedbackFormSchema),
  FeedbackFormResponse: mongoose.models.FeedbackFormResponse || mongoose.model('FeedbackFormResponse', feedbackFormResponseSchema),
};
