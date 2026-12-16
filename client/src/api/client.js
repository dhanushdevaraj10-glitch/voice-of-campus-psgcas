const API_BASE = '/api';

async function request(path, options = {}) {
  const isFormData = options.body instanceof FormData;
  const headers = {
    ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
    ...(options.headers || {}),
  };

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
    credentials: 'include',
  });

  const contentType = res.headers.get('content-type') || '';
  const data = contentType.includes('application/json') ? await res.json() : null;

  if (!res.ok) {
    const err = new Error(data?.error || `Request failed with status ${res.status}`);
    err.status = res.status;
    err.data = data;
    throw err;
  }

  return data;
}

function makeIdempotencyKey() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export const api = {
  getSetupStatus: () => request('/auth/setup-status'),
  setupInitialAdmin: (payload) =>
    request('/auth/setup-admin', { method: 'POST', body: JSON.stringify(payload) }),
  registerAdmin: (payload) =>
    request('/auth/register-admin', { method: 'POST', body: JSON.stringify(payload) }),
  registerStudent: (payload) =>
    request('/auth/register-student', { method: 'POST', body: JSON.stringify(payload) }),
  login: (payload) =>
    request('/auth/login', { method: 'POST', body: JSON.stringify(payload) }),
  logout: () => request('/auth/logout', { method: 'POST' }),
  logoutAll: () => request('/auth/logout-all', { method: 'POST' }),
  getMe: () => request('/auth/me'),
  changePassword: (payload) =>
    request('/auth/change-password', { method: 'POST', body: JSON.stringify(payload) }),
  forgotPassword: (identifier) =>
    request('/auth/forgot-password', { method: 'POST', body: JSON.stringify({ identifier }) }),
  resetPassword: (payload) =>
    request('/auth/reset-password', { method: 'POST', body: JSON.stringify(payload) }),

  getDepartments: () => request('/departments'),
  getMeta: () => request('/complaints/meta'),

  submitComplaint: (formData) =>
    request('/complaints', {
      method: 'POST',
      body: formData,
      headers: { 'Idempotency-Key': makeIdempotencyKey() },
    }),
  getMyComplaints: (params = {}) => {
    const qs = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== '' && v != null)).toString();
    return request(`/complaints/my${qs ? `?${qs}` : ''}`);
  },
  getComplaintDetail: (id) => request(`/complaints/${id}`),
  addComplaintResponse: (id, payload) =>
    request(`/complaints/${id}/responses`, { method: 'POST', body: JSON.stringify(payload) }),
  reopenComplaint: (id, reason) =>
    request(`/complaints/${id}/reopen`, { method: 'POST', body: JSON.stringify({ reason }) }),

  submitFeedback: (payload) =>
    request('/feedback', {
      method: 'POST',
      body: JSON.stringify(payload),
      headers: { 'Idempotency-Key': makeIdempotencyKey() },
    }),
  getMyFeedback: (params = {}) => {
    const qs = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== '' && v != null)).toString();
    return request(`/feedback/my${qs ? `?${qs}` : ''}`);
  },

  getNotifications: () => request('/notifications'),
  markNotificationRead: (id) => request(`/notifications/${id}/read`, { method: 'PATCH' }),
  markAllNotificationsRead: () => request('/notifications/read-all', { method: 'POST' }),

  // Admin endpoints
  getAdminStats: () => request('/admin/stats'),
  getAdminComplaints: (params = {}) => {
    const qs = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== '' && v != null)).toString();
    return request(`/admin/complaints${qs ? `?${qs}` : ''}`);
  },
  assignComplaint: (id, payload) =>
    request(`/admin/complaints/${id}/assign`, { method: 'PATCH', body: JSON.stringify(payload) }),
  updateComplaintStatus: (id, payload) =>
    request(`/admin/complaints/${id}/status`, { method: 'PATCH', body: JSON.stringify(payload) }),

  getAdminFeedback: (params = {}) => {
    const qs = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== '' && v != null)).toString();
    return request(`/admin/feedback${qs ? `?${qs}` : ''}`);
  },
  updateAdminFeedback: (id, payload) =>
    request(`/admin/feedback/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),

  getAdminDepartments: () => request('/admin/departments'),
  createDepartment: (payload) =>
    request('/admin/departments', { method: 'POST', body: JSON.stringify(payload) }),
  updateDepartment: (id, payload) =>
    request(`/admin/departments/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),

  getAdminStudents: (search = '') =>
    request(`/admin/students${search ? `?search=${encodeURIComponent(search)}` : ''}`),
  toggleStudentStatus: (id, isActive) =>
    request(`/admin/students/${id}/status`, { method: 'PATCH', body: JSON.stringify({ isActive }) }),
  resetStudentPassword: (id, newPassword) =>
    request(`/admin/students/${id}/reset-password`, { method: 'POST', body: JSON.stringify({ newPassword }) }),

  getAdminAccounts: () => request('/admin/admins'),
  createAdminAccount: (payload) =>
    request('/admin/admins', { method: 'POST', body: JSON.stringify(payload) }),
  updateAdminAccount: (id, payload) =>
    request(`/admin/admins/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),

  getAuditLogs: (limit = 100) => request(`/admin/audit-logs?limit=${limit}`),
  getMonitoring: () => request('/admin/monitoring'),

  sendAdminNotification: (payload) =>
    request('/admin/notifications/send', { method: 'POST', body: JSON.stringify(payload) }),
  getAdminSentNotifications: (limit = 50) => request(`/admin/notifications/sent?limit=${limit}`),

  // Custom Feedback Forms (Google-Forms-style)
  createFeedbackForm: (payload) =>
    request('/feedback-forms', { method: 'POST', body: JSON.stringify(payload) }),
  getAdminFeedbackForms: () => request('/feedback-forms/admin'),
  getAdminFeedbackFormDetail: (id) => request(`/feedback-forms/admin/${id}`),
  toggleFeedbackFormStatus: (id, isActive) =>
    request(`/feedback-forms/admin/${id}/status`, { method: 'PATCH', body: JSON.stringify({ isActive }) }),
  deleteFeedbackForm: (id) =>
    request(`/feedback-forms/admin/${id}`, { method: 'DELETE' }),
  getAssignedFeedbackForms: () => request('/feedback-forms/assigned'),
  getFeedbackFormDetail: (id) => request(`/feedback-forms/${id}`),
  submitFeedbackFormResponse: (id, payload) =>
    request(`/feedback-forms/${id}/respond`, { method: 'POST', body: JSON.stringify(payload) }),
};
