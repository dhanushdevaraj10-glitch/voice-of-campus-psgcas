import React, { useEffect, useState, useCallback } from 'react';
import { AppShell } from '../components/AppShell';
import { PasswordInput } from '../components/PasswordInput';
import { formatDateTime } from '../components/StatusBadge';
import { useAuth } from '../context/AuthContext';
import { api } from '../api/client';

export function AdminDepartmentsPage() {
  const [departments, setDepartments] = useState([]);
  const [form, setForm] = useState({ code: '', name: '', category: 'Academic', headName: '', email: '' });
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const load = useCallback(async () => {
    try {
      const res = await api.getAdminDepartments();
      setDepartments(res.departments || []);
    } catch (err) {
      setError(err.message);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function handleCreate(e) {
    e.preventDefault();
    setError('');
    setSuccess('');
    try {
      await api.createDepartment(form);
      setForm({ code: '', name: '', category: 'Academic', headName: '', email: '' });
      setSuccess('Department created.');
      await load();
    } catch (err) {
      setError(err.message);
    }
  }

  async function toggleActive(dept) {
    setError('');
    try {
      await api.updateDepartment(dept.id, { isActive: !dept.isActive });
      await load();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <AppShell title="Departments" breadcrumb="Admin Console / Departments">
      {error && <div className="alert alert-error">{error}</div>}
      {success && <div className="alert alert-success">{success}</div>}

      <div className="two-col">
        <div className="card">
          <h2 className="card-title">Campus &amp; Academic Departments ({departments.length})</h2>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Code</th>
                  <th>Department Name</th>
                  <th>Category</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {departments.map((d) => (
                  <tr key={d.id}>
                    <td><strong>{d.code}</strong></td>
                    <td>
                      {d.name}
                      {d.headName && <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>Head: {d.headName}</div>}
                    </td>
                    <td>{d.category}</td>
                    <td>{d.isActive ? 'Active' : 'Inactive'}</td>
                    <td>
                      <button type="button" className="btn btn-sm btn-secondary" onClick={() => toggleActive(d)}>
                        {d.isActive ? 'Deactivate' : 'Activate'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="card">
          <h2 className="card-title">Add Department</h2>
          <form onSubmit={handleCreate}>
            <div className="form-group">
              <label className="form-label">Department Code *</label>
              <input
                type="text"
                className="form-input"
                placeholder="e.g. DATA_SCI"
                value={form.code}
                onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })}
                required
              />
            </div>
            <div className="form-group">
              <label className="form-label">Department Name *</label>
              <input
                type="text"
                className="form-input"
                placeholder="e.g. Department of Data Science"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                required
              />
            </div>
            <div className="form-group">
              <label className="form-label">Category</label>
              <select
                className="form-select"
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
              >
                <option value="Academic">Academic</option>
                <option value="Administrative">Administrative</option>
                <option value="Facility">Facility</option>
              </select>
            </div>
            <div className="form-group">
              <label className="form-label">Head / Coordinator Name</label>
              <input
                type="text"
                className="form-input"
                value={form.headName}
                onChange={(e) => setForm({ ...form, headName: e.target.value })}
              />
            </div>
            <div className="form-group">
              <label className="form-label">Department Email</label>
              <input
                type="email"
                className="form-input"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
              />
            </div>
            <button type="submit" className="btn btn-primary">Create Department</button>
          </form>
        </div>
      </div>
    </AppShell>
  );
}

export function AdminAccountsPage() {
  const { user } = useAuth();
  const [students, setStudents] = useState([]);
  const [admins, setAdmins] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [studentSearch, setStudentSearch] = useState('');
  const [adminForm, setAdminForm] = useState({
    username: 'PSGCAS',
    fullName: '',
    email: '',
    designation: 'Administrator',
    departmentId: '',
    role: 'admin',
    password: '',
  });
  const [resetTarget, setResetTarget] = useState(null);
  const [resetPass, setResetPass] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const loadAll = useCallback(async () => {
    try {
      const [sRes, aRes, dRes] = await Promise.all([
        api.getAdminStudents(studentSearch),
        api.getAdminAccounts(),
        api.getAdminDepartments(),
      ]);
      setStudents(sRes.students || []);
      setAdmins(aRes.admins || []);
      setDepartments(dRes.departments || []);
    } catch (err) {
      setError(err.message);
    }
  }, [studentSearch]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  async function handleCreateAdmin(e) {
    e.preventDefault();
    setError('');
    setSuccess('');
    try {
      const res = await api.createAdminAccount({
        ...adminForm,
        departmentId: adminForm.departmentId || null,
      });
      setSuccess(res.message);
      setAdminForm({
        username: 'PSGCAS',
        fullName: '',
        email: '',
        designation: 'Administrator',
        departmentId: '',
        role: 'admin',
        password: '',
      });
      await loadAll();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleToggleStudent(stu) {
    setError('');
    try {
      await api.toggleStudentStatus(stu.id, !stu.isActive);
      await loadAll();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleResetStudentPassword(e) {
    e.preventDefault();
    setError('');
    setSuccess('');
    try {
      const res = await api.resetStudentPassword(resetTarget.id, resetPass);
      setSuccess(res.message);
      setResetTarget(null);
      setResetPass('');
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <AppShell title="User & Admin Accounts" breadcrumb="Admin Console / Accounts">
      {error && <div className="alert alert-error">{error}</div>}
      {success && <div className="alert alert-success">{success}</div>}

      <div className="two-col" style={{ marginBottom: 18 }}>
        <div className="card">
          <h2 className="card-title">Administrators ({admins.length})</h2>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Username</th>
                  <th>Name &amp; Designation</th>
                  <th>Role</th>
                  <th>Status</th>
                  <th>Last Login</th>
                </tr>
              </thead>
              <tbody>
                {admins.map((a) => (
                  <tr key={a.id}>
                    <td><strong>{a.username}</strong></td>
                    <td>
                      {a.fullName}
                      <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                        {a.designation} • {a.email}
                      </div>
                    </td>
                    <td>{a.role}</td>
                    <td>{a.isActive ? 'Active' : 'Inactive'}</td>
                    <td style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                      {formatDateTime(a.lastLoginAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="card">
          <h2 className="card-title">Create Administrator Account</h2>
          <form onSubmit={handleCreateAdmin}>
            <div className="form-group">
              <label className="form-label">Admin Username (Fixed)</label>
              <input
                type="text"
                className="form-input"
                value="PSGCAS"
                readOnly
                style={{ background: '#f8f9fb', fontWeight: 600 }}
              />
            </div>
            <div className="form-group">
              <label className="form-label">Full Name *</label>
              <input
                type="text"
                className="form-input"
                value={adminForm.fullName}
                onChange={(e) => setAdminForm({ ...adminForm, fullName: e.target.value })}
                required
              />
            </div>
            <div className="form-group">
              <label className="form-label">Official Email *</label>
              <input
                type="email"
                className="form-input"
                value={adminForm.email}
                onChange={(e) => setAdminForm({ ...adminForm, email: e.target.value })}
                required
              />
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 10 }}>
              <div className="form-group">
                <label className="form-label">Role</label>
                <select
                  className="form-select"
                  value={adminForm.role}
                  onChange={(e) => setAdminForm({ ...adminForm, role: e.target.value })}
                >
                  <option value="admin">Admin</option>
                  <option value="department_admin">Department Admin</option>
                  {user?.role === 'super_admin' && <option value="super_admin">Super Admin</option>}
                </select>
              </div>
              <div className="form-group">
                <label className="form-label">Department (Optional)</label>
                <select
                  className="form-select"
                  value={adminForm.departmentId}
                  onChange={(e) => setAdminForm({ ...adminForm, departmentId: e.target.value })}
                >
                  <option value="">All / Campus-Wide</option>
                  {departments.map((d) => (
                    <option key={d.id} value={d.id}>{d.code}</option>
                  ))}
                </select>
              </div>
            </div>
            <div className="form-group">
              <label className="form-label">Designation</label>
              <input
                type="text"
                className="form-input"
                value={adminForm.designation}
                onChange={(e) => setAdminForm({ ...adminForm, designation: e.target.value })}
              />
            </div>
            <div className="form-group">
              <label className="form-label">Initial Password (min 8 chars) *</label>
              <PasswordInput
                value={adminForm.password}
                onChange={(e) => setAdminForm({ ...adminForm, password: e.target.value })}
                minLength={8}
                required
              />
            </div>
            <button type="submit" className="btn btn-primary">Create Admin Account</button>
          </form>
        </div>
      </div>

      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, marginBottom: 14, flexWrap: 'wrap' }}>
          <h2 className="card-title" style={{ margin: 0 }}>Registered Students ({students.length})</h2>
          <input
            type="text"
            className="form-input"
            style={{ maxWidth: 280 }}
            placeholder="Search roll number, name, email..."
            value={studentSearch}
            onChange={(e) => setStudentSearch(e.target.value)}
          />
        </div>

        {resetTarget && (
          <form
            onSubmit={handleResetStudentPassword}
            className="alert alert-info"
            style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}
          >
            <span>Reset password for <strong>{resetTarget.rollNumber}</strong>:</span>
            <div style={{ maxWidth: 240 }}>
              <PasswordInput
                placeholder="New password (min 8 chars)"
                value={resetPass}
                onChange={(e) => setResetPass(e.target.value)}
                minLength={8}
                required
              />
            </div>
            <button type="submit" className="btn btn-sm btn-primary">Save Password</button>
            <button type="button" className="btn btn-sm btn-secondary" onClick={() => setResetTarget(null)}>Cancel</button>
          </form>
        )}

        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Roll Number</th>
                <th>Full Name</th>
                <th>Department &amp; Batch</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {students.map((s) => (
                <tr key={s.id}>
                  <td><strong>{s.rollNumber}</strong></td>
                  <td>
                    {s.fullName}
                    <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{s.email}</div>
                  </td>
                  <td>{s.departmentCode} • {s.batchYear}</td>
                  <td>{s.isActive ? 'Active' : 'Deactivated'}</td>
                  <td style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <button type="button" className="btn btn-sm btn-secondary" onClick={() => handleToggleStudent(s)}>
                      {s.isActive ? 'Deactivate' : 'Activate'}
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm btn-secondary"
                      onClick={() => {
                        setResetTarget(s);
                        setResetPass('');
                      }}
                    >
                      Reset Password
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </AppShell>
  );
}

export function AdminAuditLogsPage() {
  const [logs, setLogs] = useState([]);
  const [monitor, setMonitor] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    Promise.all([api.getAuditLogs(150), api.getMonitoring()])
      .then(([logRes, monRes]) => {
        setLogs(logRes.logs || []);
        setMonitor(monRes);
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  return (
    <AppShell title="Audit Logs" breadcrumb="Admin Console / Audit Logs">
      {error && <div className="alert alert-error">{error}</div>}
      {monitor && (
        <div className="card" style={{ marginBottom: 18 }}>
          <h2 className="card-title">System Monitoring &amp; Performance</h2>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 12 }}>
            <div style={{ padding: 12, borderRadius: 8, background: 'var(--bg-muted)', border: '1px solid var(--border-subtle)' }}>
              <div style={{ fontSize: 11.5, color: 'var(--text-muted)', fontWeight: 700 }}>REQUESTS SERVED</div>
              <div style={{ fontSize: 20, fontWeight: 700, marginTop: 4 }}>{monitor.monitoring.totalRequests}</div>
            </div>
            <div style={{ padding: 12, borderRadius: 8, background: 'var(--bg-muted)', border: '1px solid var(--border-subtle)' }}>
              <div style={{ fontSize: 11.5, color: 'var(--text-muted)', fontWeight: 700 }}>AVG LATENCY</div>
              <div style={{ fontSize: 20, fontWeight: 700, marginTop: 4 }}>{monitor.monitoring.avgLatencyMs} ms</div>
            </div>
            <div style={{ padding: 12, borderRadius: 8, background: 'var(--bg-muted)', border: '1px solid var(--border-subtle)' }}>
              <div style={{ fontSize: 11.5, color: 'var(--text-muted)', fontWeight: 700 }}>LIVE SSE STREAMS</div>
              <div style={{ fontSize: 20, fontWeight: 700, marginTop: 4 }}>{monitor.realtime.connections}</div>
            </div>
            <div style={{ padding: 12, borderRadius: 8, background: 'var(--bg-muted)', border: '1px solid var(--border-subtle)' }}>
              <div style={{ fontSize: 11.5, color: 'var(--text-muted)', fontWeight: 700 }}>CACHE HITS</div>
              <div style={{ fontSize: 20, fontWeight: 700, marginTop: 4 }}>{monitor.cache.hits}</div>
            </div>
            <div style={{ padding: 12, borderRadius: 8, background: 'var(--bg-muted)', border: '1px solid var(--border-subtle)' }}>
              <div style={{ fontSize: 11.5, color: 'var(--text-muted)', fontWeight: 700 }}>5XX ERRORS</div>
              <div style={{ fontSize: 20, fontWeight: 700, marginTop: 4, color: monitor.monitoring.statusBuckets.s5xx ? 'var(--danger)' : 'var(--success)' }}>
                {monitor.monitoring.statusBuckets.s5xx}
              </div>
            </div>
            <div style={{ padding: 12, borderRadius: 8, background: 'var(--bg-muted)', border: '1px solid var(--border-subtle)' }}>
              <div style={{ fontSize: 11.5, color: 'var(--text-muted)', fontWeight: 700 }}>MEMORY (RSS)</div>
              <div style={{ fontSize: 20, fontWeight: 700, marginTop: 4 }}>{monitor.monitoring.memoryRssMb} MB</div>
            </div>
          </div>
        </div>
      )}
      <div className="card">
        <h2 className="card-title">Security &amp; Administrative Audit Trail</h2>
        {loading ? null : logs.length === 0 ? (
          <p style={{ color: 'var(--text-muted)' }}>No audit entries recorded yet.</p>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Timestamp</th>
                  <th>Actor</th>
                  <th>Action</th>
                  <th>Target</th>
                  <th>Details</th>
                </tr>
              </thead>
              <tbody>
                {logs.map((l) => (
                  <tr key={l.id}>
                    <td style={{ whiteSpace: 'nowrap', color: 'var(--text-secondary)' }}>
                      {formatDateTime(l.createdAt)}
                    </td>
                    <td>
                      <strong>{l.actorUsername}</strong>{' '}
                      <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>({l.actorRole})</span>
                    </td>
                    <td><code>{l.action}</code></td>
                    <td>{l.targetType}</td>
                    <td style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                      {JSON.stringify(l.details)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </AppShell>
  );
}
