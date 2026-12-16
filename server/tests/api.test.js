const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const http = require('node:http');

const { initDb, createAdapter } = require('../src/db');
const { createApp } = require('../src/app');

async function startTestServer(dbPath) {
  const adapter = createAdapter('sqlite', dbPath);
  await initDb(adapter);
  const app = createApp();
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  return {
    server,
    adapter,
    baseUrl: `http://127.0.0.1:${addr.port}`,
  };
}

class ApiClient {
  constructor(baseUrl) {
    this.baseUrl = baseUrl;
    this.cookie = '';
  }

  async req(urlPath, { method = 'GET', json, formData, headers: extraHeaders = {} } = {}) {
    const headers = { ...extraHeaders };
    if (this.cookie) headers.Cookie = this.cookie;
    let body;
    if (json !== undefined) {
      headers['Content-Type'] = 'application/json';
      body = JSON.stringify(json);
    } else if (formData) {
      body = formData;
    }

    const res = await fetch(`${this.baseUrl}${urlPath}`, { method, headers, body });
    const setCookie = res.headers.get('set-cookie');
    if (setCookie) {
      this.cookie = setCookie.split(';')[0];
    }
    const ct = res.headers.get('content-type') || '';
    const data = ct.includes('application/json') ? await res.json() : await res.text();
    return { status: res.status, data, headers: res.headers };
  }
}

test('Voice of Campus end-to-end lifecycle, privacy, RBAC, and persistence', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'voc-test-'));
  const dbPath = path.join(tmpDir, 'test.db');

  let ctx = await startTestServer(dbPath);

  try {
    const setupClient = new ApiClient(ctx.baseUrl);

    // 1. Setup status shows initial admin needed
    let r = await setupClient.req('/api/auth/setup-status');
    assert.equal(r.status, 200);
    assert.equal(r.data.needsInitialAdmin, true);

    // 2. Initialize primary PSGCAS super_admin
    r = await setupClient.req('/api/auth/setup-admin', {
      method: 'POST',
      json: {
        username: 'PSGCAS',
        fullName: 'Dr. R. Principal',
        email: 'principal@psgcas.ac.in',
        designation: 'Chief Grievance Officer',
        password: 'AdminStrongPassword!9',
      },
    });
    assert.equal(r.status, 201);
    assert.equal(r.data.user.username, 'PSGCAS');
    assert.equal(r.data.user.passwordHash, undefined);

    // 3. Second setup-admin call must be blocked (403)
    r = await setupClient.req('/api/auth/setup-admin', {
      method: 'POST',
      json: {
        username: 'PSGCAS_HACK',
        fullName: 'Hacker',
        email: 'hack@psgcas.ac.in',
        password: 'Password123!',
      },
    });
    assert.equal(r.status, 403);

    // 4. Create a second admin via authorized PSGCAS admin (same fixed username PSGCAS, distinct email & password)
    r = await setupClient.req('/api/admin/admins', {
      method: 'POST',
      json: {
        username: 'PSGCAS',
        fullName: 'IT Coordinator',
        email: 'itadmin@psgcas.ac.in',
        designation: 'IT Cell Admin',
        role: 'admin',
        password: 'SecondAdminPass!9',
      },
    });
    assert.equal(r.status, 201);
    assert.equal(r.data.admin.username, 'PSGCAS');
    assert.equal(r.data.admin.email, 'itadmin@psgcas.ac.in');

    // 4b. /api/auth/register-admin requires valid existing PSGCAS admin approval & records failures
    const publicClient = new ApiClient(ctx.baseUrl);
    r = await publicClient.req('/api/auth/register-admin', {
      method: 'POST',
      json: {
        authorizingPassword: 'WrongPassword!',
        username: 'PSGCAS',
        fullName: 'Unauthorized',
        email: 'unauth@psgcas.ac.in',
        password: 'Password123!',
      },
    });
    assert.equal(r.status, 403);

    r = await publicClient.req('/api/auth/register-admin', {
      method: 'POST',
      json: {
        authorizingPassword: 'AdminStrongPassword!9',
        username: 'PSGCAS',
        fullName: 'Dean Student Affairs',
        email: 'dean@psgcas.ac.in',
        designation: 'Dean',
        role: 'admin',
        password: 'DeanPassword!9',
      },
    });
    assert.equal(r.status, 201);
    assert.equal(r.data.user.username, 'PSGCAS');
    assert.equal(r.data.user.email, 'dean@psgcas.ac.in');

    // 4c. Create an admin sharing a password with IT Coordinator to verify email disambiguation on login
    r = await setupClient.req('/api/admin/admins', {
      method: 'POST',
      json: {
        username: 'PSGCAS',
        fullName: 'Library Admin',
        email: 'lib@psgcas.ac.in',
        designation: 'Librarian',
        role: 'department_admin',
        password: 'SecondAdminPass!9',
      },
    });
    assert.equal(r.status, 201);

    const ambigClient = new ApiClient(ctx.baseUrl);
    r = await ambigClient.req('/api/auth/login', {
      method: 'POST',
      json: { username: 'PSGCAS', password: 'SecondAdminPass!9', accountType: 'admin' },
    });
    assert.equal(r.status, 409);
    assert.equal(r.data.requiresEmail, true);

    r = await ambigClient.req('/api/auth/login', {
      method: 'POST',
      json: { username: 'PSGCAS', email: 'lib@psgcas.ac.in', password: 'SecondAdminPass!9', accountType: 'admin' },
    });
    assert.equal(r.status, 200);
    assert.equal(r.data.user.email, 'lib@psgcas.ac.in');

    // 4d. Failed admin login lockout after 5 wrong attempts + AuditLog verification
    const attacker = new ApiClient(ctx.baseUrl);
    for (let i = 1; i <= 4; i++) {
      r = await attacker.req('/api/auth/login', {
        method: 'POST',
        json: { username: 'PSGCAS', email: 'itadmin@psgcas.ac.in', password: 'WrongPassword!', accountType: 'admin' },
      });
      assert.equal(r.status, 401);
    }
    r = await attacker.req('/api/auth/login', {
      method: 'POST',
      json: { username: 'PSGCAS', email: 'itadmin@psgcas.ac.in', password: 'WrongPassword!', accountType: 'admin' },
    });
    assert.equal(r.status, 429);

    // Even a 6th attempt with the right password for that locked email is blocked during lockout
    r = await attacker.req('/api/auth/login', {
      method: 'POST',
      json: { username: 'PSGCAS', email: 'itadmin@psgcas.ac.in', password: 'SecondAdminPass!9', accountType: 'admin' },
    });
    assert.equal(r.status, 429);

    // Clear that specific test lockout via Admin audit log check + login on a separate admin (PSGCAS main)
    const auditRes = await setupClient.req('/api/admin/audit-logs?limit=20');
    assert.equal(auditRes.status, 200);
    assert.ok(auditRes.data.logs.some((l) => l.action === 'ADMIN_LOGIN_LOCKED'));
    assert.ok(auditRes.data.logs.some((l) => l.action === 'ADMIN_LOGIN_FAILED'));

    // 5. Fetch default department (B.Com Computer Application - B) & create an additional department for assignment tests
    const deptRes = await setupClient.req('/api/departments');
    assert.equal(deptRes.status, 200);
    assert.equal(deptRes.data.departments.length, 1);
    const csDept = deptRes.data.departments[0];
    assert.equal(csDept.name, 'B.Com Computer Application - B');

    const newDeptRes = await setupClient.req('/api/admin/departments', {
      method: 'POST',
      json: { code: 'ITSYS', name: 'Campus IT & Network Cell', category: 'Facility' },
    });
    assert.equal(newDeptRes.status, 201);
    const itCellDept = newDeptRes.data.department;

    const stu1 = new ApiClient(ctx.baseUrl);
    r = await stu1.req('/api/auth/register-student', {
      method: 'POST',
      json: {
        rollNumber: '24BCC501',
        fullName: 'Dhanush D',
        email: '24bcc501@psgcas.ac.in',
        departmentId: csDept.id,
        batchYear: '2024-2027',
        password: 'StudentPass!123',
      },
    });
    assert.equal(r.status, 201);
    assert.equal(r.data.user.rollNumber, '24BCC501');

    const stu2 = new ApiClient(ctx.baseUrl);
    r = await stu2.req('/api/auth/register-student', {
      method: 'POST',
      json: {
        rollNumber: '24BCC502',
        fullName: 'Ananya S',
        email: '24bcc502@psgcas.ac.in',
        departmentId: csDept.id,
        batchYear: '2024-2027',
        password: 'StudentPass!456',
      },
    });
    assert.equal(r.status, 201);

    // Student cannot access admin routes
    r = await stu1.req('/api/admin/complaints');
    assert.equal(r.status, 403);

    // 6. Student 1 submits a named complaint with PNG attachment
    const fd = new FormData();
    fd.append('title', 'Lab projector flickering in CS Lab 2');
    fd.append('category', 'Laboratory');
    fd.append('departmentId', csDept.id);
    fd.append('location', 'CS Block - Lab 2');
    fd.append('description', 'Projector in CS Lab 2 flickers continuously during morning classes.');
    fd.append('isAnonymous', 'false');
    const pngBytes = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    fd.append('attachment', new Blob([pngBytes], { type: 'image/png' }), 'projector.png');

    r = await stu1.req('/api/complaints', { method: 'POST', formData: fd });
    assert.equal(r.status, 201);
    const namedComplaintId = r.data.complaint.id;
    assert.match(r.data.complaint.complaintCode, /^VOC-\d{4}-0001$/);
    assert.ok(r.data.complaint.attachment);

    // 7. Student 1 submits an ANONYMOUS complaint
    const fdAnon = new FormData();
    fdAnon.append('title', 'Campus Wi-Fi drops in Library');
    fdAnon.append('category', 'IT & Network');
    fdAnon.append('departmentId', itCellDept.id);
    fdAnon.append('location', 'Central Library 2nd Floor');
    fdAnon.append('description', 'Wi-Fi disconnects every 5 minutes when students access LMS.');
    fdAnon.append('isAnonymous', 'true');

    r = await stu1.req('/api/complaints', { method: 'POST', formData: fdAnon });
    assert.equal(r.status, 201);
    const anonComplaintId = r.data.complaint.id;
    assert.match(r.data.complaint.complaintCode, /^VOC-\d{4}-0002$/);

    // 8. Isolation check: Student 2 CANNOT read Student 1's complaints or attachment
    r = await stu2.req(`/api/complaints/${namedComplaintId}`);
    assert.equal(r.status, 403);
    r = await stu2.req(`/api/complaints/${namedComplaintId}/attachment`);
    assert.equal(r.status, 403);
    r = await stu2.req('/api/complaints/my');
    assert.equal(r.data.complaints.length, 0);

    // 9. Admin login as PSGCAS (Library Admin's email+password) and verify anonymous privacy
    const admin2 = new ApiClient(ctx.baseUrl);
    r = await admin2.req('/api/auth/login', {
      method: 'POST',
      json: { username: 'PSGCAS', email: 'lib@psgcas.ac.in', password: 'SecondAdminPass!9', accountType: 'admin' },
    });
    assert.equal(r.status, 200);
    assert.equal(r.data.user.email, 'lib@psgcas.ac.in');

    r = await admin2.req('/api/admin/complaints');
    assert.equal(r.status, 200);
    assert.equal(r.data.complaints.length, 2);

    const adminViewAnon = r.data.complaints.find((c) => c.id === anonComplaintId);
    assert.equal(adminViewAnon.submittedBy.isAnonymous, true);
    assert.equal(adminViewAnon.submittedBy.rollNumber, 'Anonymous');
    assert.equal(adminViewAnon.submittedBy.fullName, 'Anonymous Student');
    assert.equal(adminViewAnon.submittedBy.email, undefined);

    const adminViewNamed = r.data.complaints.find((c) => c.id === namedComplaintId);
    assert.equal(adminViewNamed.submittedBy.isAnonymous, true);
    assert.equal(adminViewNamed.submittedBy.rollNumber, 'Anonymous');
    assert.equal(adminViewNamed.submittedBy.fullName, 'Anonymous Student');
    assert.equal(adminViewNamed.submittedBy.email, undefined);

    const adminDetail = await admin2.req(`/api/complaints/${namedComplaintId}`);
    assert.equal(adminDetail.status, 200);
    assert.equal(adminDetail.data.complaint.submittedBy.fullName, 'Anonymous Student');
    assert.equal(adminDetail.data.complaint.history[0].changedByName, 'Anonymous Student');

    // 10. Admin assigns complaint to ITSYS, rejects validation without reason, then resolves
    r = await admin2.req(`/api/admin/complaints/${namedComplaintId}/assign`, {
      method: 'PATCH',
      json: { departmentId: itCellDept.id, note: 'Assigned to IT hardware team.' },
    });
    assert.equal(r.status, 200);
    assert.equal(r.data.complaint.status, 'Assigned');

    r = await admin2.req(`/api/admin/complaints/${namedComplaintId}/status`, {
      method: 'PATCH',
      json: { status: 'Rejected', rejectionReason: '' },
    });
    assert.equal(r.status, 400);

    r = await admin2.req(`/api/admin/complaints/${namedComplaintId}/status`, {
      method: 'PATCH',
      json: { status: 'Resolved', resolutionDetails: 'Replaced faulty HDMI cable and projector lamp.' },
    });
    assert.equal(r.status, 200);
    assert.equal(r.data.complaint.status, 'Resolved');

    // Admin adds one public response and one internal note
    await admin2.req(`/api/complaints/${namedComplaintId}/responses`, {
      method: 'POST',
      json: { message: 'Please verify during tomorrow lab session.', isInternalNote: false },
    });
    await admin2.req(`/api/complaints/${namedComplaintId}/responses`, {
      method: 'POST',
      json: { message: 'Internal vendor invoice #441.', isInternalNote: true },
    });

    // Student sees public response, NOT internal note
    r = await stu1.req(`/api/complaints/${namedComplaintId}`);
    assert.equal(r.status, 200);
    assert.equal(r.data.complaint.responses.length, 1);
    assert.equal(r.data.complaint.responses[0].isInternalNote, false);
    assert.ok(r.data.complaint.history.length >= 3);

    // Student reopens resolved complaint
    r = await stu1.req(`/api/complaints/${namedComplaintId}/reopen`, {
      method: 'POST',
      json: { reason: 'Projector still dims after 10 minutes.' },
    });
    assert.equal(r.status, 200);

    // 11. Separate Feedback submission & admin reply (student identity always hidden from admins)
    r = await stu1.req('/api/feedback', {
      method: 'POST',
      json: {
        title: 'Extend library evening hours',
        category: 'Campus Facilities',
        message: 'Keeping the library open until 8 PM during exam weeks helps hostellers.',
        isAnonymous: false,
      },
    });
    assert.equal(r.status, 201);
    const feedbackId = r.data.feedback.id;

    r = await admin2.req('/api/admin/feedback');
    assert.equal(r.status, 200);
    assert.equal(r.data.feedback[0].submittedBy.isAnonymous, true);
    assert.equal(r.data.feedback[0].submittedBy.rollNumber, 'Anonymous');
    assert.equal(r.data.feedback[0].submittedBy.fullName, 'Anonymous Student');
    assert.equal(r.data.feedback[0].submittedBy.email, undefined);

    r = await admin2.req(`/api/admin/feedback/${feedbackId}`, {
      method: 'PATCH',
      json: { status: 'Acknowledged', adminReply: 'Forwarded to Library Committee.' },
    });
    assert.equal(r.status, 200);

    // Check student notifications accumulated across all events
    r = await stu1.req('/api/notifications');
    assert.equal(r.status, 200);
    assert.ok(r.data.notifications.length >= 5);

    // 11b. Admin sends broadcast & direct student notifications (all_students and specific_students)
    const beforeStu1 = (await stu1.req('/api/notifications')).data.unreadCount;
    const beforeStu2 = (await stu2.req('/api/notifications')).data.unreadCount;

    // Student cannot send admin notifications
    r = await stu1.req('/api/admin/notifications/send', {
      method: 'POST',
      json: { targetType: 'all_students', title: 'Test', message: 'Unauthorized broadcast' },
    });
    assert.equal(r.status, 403);

    // Admin sends to ALL students
    r = await admin2.req('/api/admin/notifications/send', {
      method: 'POST',
      json: {
        targetType: 'all_students',
        title: 'Semester Exam Hall Tickets',
        message: 'Collect your hall tickets from the department office by Friday.',
      },
    });
    assert.equal(r.status, 201);
    assert.equal(r.data.recipientCount, 2);

    // Admin sends to ONLY student 24BCC502 (specific_students)
    const stu2List = await admin2.req('/api/admin/students?search=24BCC502');
    const stu2Id = stu2List.data.students[0].id;
    r = await admin2.req('/api/admin/notifications/send', {
      method: 'POST',
      json: {
        targetType: 'specific_students',
        studentIds: [stu2Id],
        title: 'Individual Scholarship Document Reminder',
        message: 'Please submit your income certificate copy at Office Counter 2.',
      },
    });
    assert.equal(r.status, 201);
    assert.equal(r.data.recipientCount, 1);

    const afterStu1 = await stu1.req('/api/notifications');
    const afterStu2 = await stu2.req('/api/notifications');
    assert.equal(afterStu1.data.unreadCount, beforeStu1 + 1);
    assert.equal(afterStu2.data.unreadCount, beforeStu2 + 2);

    const sentLogRes = await admin2.req('/api/admin/notifications/sent');
    assert.equal(sentLogRes.status, 200);
    assert.equal(sentLogRes.data.sentNotifications.length, 2);

    // 11c. Google-Forms-style Custom Feedback Form Builder & Student Responses
    const stu1List = await admin2.req('/api/admin/students?search=24BCC501');
    const stu1Id = stu1List.data.students[0].id;
    r = await admin2.req('/api/feedback-forms', {
      method: 'POST',
      json: {
        title: 'B.Com CA Lab Equipment Survey',
        description: 'Please rate the computer lab systems and suggest upgrades.',
        category: 'Campus Facilities',
        targetType: 'specific_students',
        studentIds: [stu1Id],
        allowAnonymous: true,
        questions: [
          { id: 'q_rate', label: 'Rate PC speed', type: 'rating', required: true },
          {
            id: 'q_issue',
            label: 'Primary issue faced',
            type: 'multiple_choice',
            required: true,
            options: ['Slow network', 'Keyboard/Mouse', 'None'],
          },
          { id: 'q_notes', label: 'Any suggestions', type: 'long_text', required: false },
        ],
      },
    });
    assert.equal(r.status, 201);
    const customFormId = r.data.form.id;
    assert.match(r.data.form.formCode, /^FRM-\d{4}-0001$/);

    // Student 1 sees assigned form; Student 2 does NOT (and gets 403 on direct access)
    const stu1Assigned = await stu1.req('/api/feedback-forms/assigned');
    assert.equal(stu1Assigned.status, 200);
    assert.equal(stu1Assigned.data.forms.length, 1);
    assert.equal(stu1Assigned.data.forms[0].hasSubmitted, false);

    const stu2Assigned = await stu2.req('/api/feedback-forms/assigned');
    assert.equal(stu2Assigned.data.forms.length, 0);
    const stu2Forbidden = await stu2.req(`/api/feedback-forms/${customFormId}`);
    assert.equal(stu2Forbidden.status, 403);

    // Student 1 submits response; duplicate submission blocked (409)
    r = await stu1.req(`/api/feedback-forms/${customFormId}/respond`, {
      method: 'POST',
      json: {
        isAnonymous: true,
        answers: {
          q_rate: 4,
          q_issue: 'Slow network',
          q_notes: 'Upgrade lab switch.',
        },
      },
    });
    assert.equal(r.status, 201);

    const dupResp = await stu1.req(`/api/feedback-forms/${customFormId}/respond`, {
      method: 'POST',
      json: { isAnonymous: false, answers: { q_rate: 5, q_issue: 'None' } },
    });
    assert.equal(dupResp.status, 409);

    // Admin views responses with student Roll Number always visible (both in Form Detail and in Feedback Inbox)
    const adminFormDetail = await admin2.req(`/api/feedback-forms/admin/${customFormId}`);
    assert.equal(adminFormDetail.status, 200);
    assert.equal(adminFormDetail.data.responses.length, 1);
    assert.equal(adminFormDetail.data.responses[0].submittedBy.isAnonymous, false);
    assert.equal(adminFormDetail.data.responses[0].submittedBy.rollNumber, '24BCC501');
    assert.equal(adminFormDetail.data.responses[0].answers.q_rate, 4);

    const inboxRes = await admin2.req('/api/admin/feedback');
    assert.equal(inboxRes.status, 200);
    assert.equal(inboxRes.data.formResponses.length, 1);
    assert.equal(inboxRes.data.formResponses[0].formTitle, 'B.Com CA Lab Equipment Survey');
    assert.equal(inboxRes.data.formResponses[0].submittedBy.rollNumber, '24BCC501');

    // Admin deletes the feedback form -> form + responses removed from Inbox & student list
    const delFormRes = await admin2.req(`/api/feedback-forms/admin/${customFormId}`, { method: 'DELETE' });
    assert.equal(delFormRes.status, 200);
    const inboxAfterDelete = await admin2.req('/api/admin/feedback');
    assert.equal(inboxAfterDelete.data.formResponses.length, 0);
    const stu1AssignedAfterDelete = await stu1.req('/api/feedback-forms/assigned');
    assert.equal(stu1AssignedAfterDelete.data.forms.length, 0);

    // 11d. Idempotency replay, caching invalidation, and system monitoring checks
    const idemKey = 'test-idem-feedback-1';
    const idemFirst = await stu1.req('/api/feedback', {
      method: 'POST',
      headers: { 'Idempotency-Key': idemKey },
      json: {
        title: 'Idempotent canteen menu board',
        category: 'Campus Facilities',
        message: 'Display daily menu timing clearly outside the canteen.',
        isAnonymous: false,
      },
    });
    assert.equal(idemFirst.status, 201);
    const idemReplay = await stu1.req('/api/feedback', {
      method: 'POST',
      headers: { 'Idempotency-Key': idemKey },
      json: {
        title: 'Idempotent canteen menu board',
        category: 'Campus Facilities',
        message: 'Display daily menu timing clearly outside the canteen.',
        isAnonymous: false,
      },
    });
    assert.equal(idemReplay.status, 201);
    assert.equal(idemReplay.headers.get('x-idempotent-replay'), 'true');
    assert.equal(idemReplay.data.feedback.id, idemFirst.data.feedback.id);
    assert.equal(idemReplay.data.feedback.feedbackCode, idemFirst.data.feedback.feedbackCode);

    const healthRes = await admin2.req('/api/health');
    assert.equal(healthRes.status, 200);
    assert.equal(healthRes.data.status, 'ok');
    assert.ok(healthRes.data.totalRequests >= 1);

    const monStudent = await stu1.req('/api/admin/monitoring');
    assert.equal(monStudent.status, 403);
    const monAdmin = await admin2.req('/api/admin/monitoring');
    assert.equal(monAdmin.status, 200);
    assert.ok(monAdmin.data.monitoring.totalRequests >= 1);
    assert.ok(monAdmin.data.cache.hits >= 0);

    // 12. Simulate full server restart against same SQLite DB file
    await ctx.adapter.close();
    await new Promise((resolve) => ctx.server.close(resolve));

    ctx = await startTestServer(dbPath);
    const stu1AfterRestart = new ApiClient(ctx.baseUrl);
    r = await stu1AfterRestart.req('/api/auth/login', {
      method: 'POST',
      json: { username: '24BCC501', password: 'StudentPass!123' },
    });
    assert.equal(r.status, 200);

    r = await stu1AfterRestart.req('/api/complaints/my');
    assert.equal(r.status, 200);
    assert.equal(r.data.complaints.length, 2);
    assert.equal(r.data.complaints.find((c) => c.id === namedComplaintId).status, 'Reopened');
  } finally {
    await ctx.adapter.close().catch(() => {});
    await new Promise((resolve) => ctx.server.close(resolve));
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
