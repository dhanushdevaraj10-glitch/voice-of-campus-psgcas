import React, { useEffect, useState, useCallback } from 'react';
import { Send, Users, UserCheck, Building2, RefreshCw } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { formatDateTime } from '../components/StatusBadge';
import { api } from '../api/client';

export function AdminNotificationsPage() {
  const [students, setStudents] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [sentHistory, setSentHistory] = useState([]);

  const [targetType, setTargetType] = useState('all_students'); // 'all_students' | 'specific_students' | 'department_students'
  const [departmentId, setDepartmentId] = useState('');
  const [selectedStudentIds, setSelectedStudentIds] = useState([]);
  const [studentSearch, setStudentSearch] = useState('');
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');

  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [sRes, dRes, hRes] = await Promise.all([
        api.getAdminStudents(),
        api.getAdminDepartments(),
        api.getAdminSentNotifications(50),
      ]);
      const activeStudents = (sRes.students || []).filter((s) => s.isActive);
      const activeDepts = (dRes.departments || []).filter((d) => d.isActive);
      setStudents(activeStudents);
      setDepartments(activeDepts);
      setSentHistory(hRes.sentNotifications || []);
      if (activeDepts.length > 0) {
        setDepartmentId((prev) => prev || activeDepts[0].id);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const filteredStudents = students.filter((s) => {
    const q = studentSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      s.rollNumber.toLowerCase().includes(q) ||
      s.fullName.toLowerCase().includes(q) ||
      (s.email || '').toLowerCase().includes(q)
    );
  });

  function toggleStudent(id) {
    setSelectedStudentIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }

  async function handleSend(e) {
    e.preventDefault();
    setError('');
    setSuccess('');

    if (targetType === 'specific_students' && selectedStudentIds.length === 0) {
      setError('Please select at least one student.');
      return;
    }

    setSending(true);
    try {
      const res = await api.sendAdminNotification({
        targetType,
        departmentId: targetType === 'department_students' ? departmentId : undefined,
        studentIds: targetType === 'specific_students' ? selectedStudentIds : undefined,
        title,
        message,
      });
      setSuccess(res.message);
      setTitle('');
      setMessage('');
      if (targetType === 'specific_students') {
        setSelectedStudentIds([]);
      }
      const hRes = await api.getAdminSentNotifications(50);
      setSentHistory(hRes.sentNotifications || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setSending(false);
    }
  }

  const targetCount =
    targetType === 'all_students'
      ? students.length
      : targetType === 'department_students'
        ? students.filter((s) => s.departmentId === departmentId).length
        : selectedStudentIds.length;

  return (
    <AppShell
      title="Send Notifications"
      breadcrumb="Admin Console / Send Notifications"
      action={
        <button type="button" className="btn btn-secondary" onClick={loadData} disabled={loading}>
          <RefreshCw size={15} />
          <span>Refresh</span>
        </button>
      }
    >
      {error && <div className="alert alert-error">{error}</div>}
      {success && <div className="alert alert-success">{success}</div>}

      <div className="two-col">
        <div className="card">
          <h2 className="card-title">Compose Student Notification</h2>
          <form onSubmit={handleSend}>
            <div className="form-group">
              <label className="form-label">Recipients *</label>
              <div className="audience-grid">
                <button
                  type="button"
                  className={`btn btn-sm ${targetType === 'all_students' ? 'btn-primary' : 'btn-secondary'}`}
                  onClick={() => setTargetType('all_students')}
                >
                  <Users size={14} />
                  <span>All Students ({students.length})</span>
                </button>
                <button
                  type="button"
                  className={`btn btn-sm ${targetType === 'specific_students' ? 'btn-primary' : 'btn-secondary'}`}
                  onClick={() => setTargetType('specific_students')}
                >
                  <UserCheck size={14} />
                  <span>Particular Student(s)</span>
                </button>
                <button
                  type="button"
                  className={`btn btn-sm ${targetType === 'department_students' ? 'btn-primary' : 'btn-secondary'}`}
                  onClick={() => setTargetType('department_students')}
                >
                  <Building2 size={14} />
                  <span>By Department</span>
                </button>
              </div>
            </div>

            {targetType === 'department_students' && (
              <div className="form-group">
                <label className="form-label">Select Department *</label>
                <select
                  className="form-select"
                  value={departmentId}
                  onChange={(e) => setDepartmentId(e.target.value)}
                  required
                >
                  {departments.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name} ({d.code})
                    </option>
                  ))}
                </select>
              </div>
            )}

            {targetType === 'specific_students' && (
              <div className="form-group">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                  <label className="form-label" style={{ margin: 0 }}>
                    Select Student(s) * ({selectedStudentIds.length} selected)
                  </label>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button
                      type="button"
                      className="btn btn-sm btn-secondary"
                      style={{ padding: '2px 8px', fontSize: 11.5 }}
                      onClick={() => setSelectedStudentIds(filteredStudents.map((s) => s.id))}
                    >
                      Select Visible
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm btn-secondary"
                      style={{ padding: '2px 8px', fontSize: 11.5 }}
                      onClick={() => setSelectedStudentIds([])}
                    >
                      Clear
                    </button>
                  </div>
                </div>
                <input
                  type="text"
                  className="form-input"
                  placeholder="Search by Roll Number (e.g. 24BCC510) or Name..."
                  value={studentSearch}
                  onChange={(e) => setStudentSearch(e.target.value)}
                  style={{ marginBottom: 8 }}
                />
                <div
                  style={{
                    maxHeight: 190,
                    overflowY: 'auto',
                    border: '1px solid var(--border-color)',
                    borderRadius: 6,
                    background: '#ffffff',
                  }}
                >
                  {filteredStudents.length === 0 ? (
                    <div style={{ padding: 12, color: 'var(--text-muted)', fontSize: 13 }}>
                      No active students match your search.
                    </div>
                  ) : (
                    filteredStudents.map((s) => {
                      const checked = selectedStudentIds.includes(s.id);
                      return (
                        <label
                          key={s.id}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 10,
                            padding: '8px 12px',
                            borderBottom: '1px solid var(--border-subtle)',
                            cursor: 'pointer',
                            background: checked ? '#f0f7ff' : 'transparent',
                          }}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleStudent(s.id)}
                          />
                          <div>
                            <strong style={{ fontSize: 13 }}>{s.rollNumber}</strong>{' '}
                            <span style={{ fontSize: 13 }}>{s.fullName}</span>
                            <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                              {s.departmentName || s.departmentCode} • {s.email}
                            </div>
                          </div>
                        </label>
                      );
                    })
                  )}
                </div>
              </div>
            )}

            <div className="form-group">
              <label className="form-label">Notification Title *</label>
              <input
                type="text"
                className="form-input"
                placeholder="e.g. Important Campus Notice / Exam Schedule Update"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                minLength={3}
                maxLength={150}
                required
              />
            </div>

            <div className="form-group">
              <label className="form-label">Message *</label>
              <textarea
                className="form-textarea"
                rows={4}
                placeholder="Write the notification message to deliver to the student(s)..."
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                minLength={5}
                maxLength={2000}
                required
              />
            </div>

            <button
              type="submit"
              className="btn btn-primary"
              disabled={sending || targetCount === 0}
            >
              <Send size={15} />
              <span>
                {sending
                  ? 'Sending Notification...'
                  : `Send Notification to ${targetCount} Student${targetCount === 1 ? '' : 's'}`}
              </span>
            </button>
          </form>
        </div>

        <div className="card">
          <h2 className="card-title">Sent Notifications Log</h2>
          {loading ? (
            <p style={{ color: 'var(--text-muted)' }}>Loading sent notifications...</p>
          ) : sentHistory.length === 0 ? (
            <div className="empty-state-box">No admin notifications have been sent yet.</div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {sentHistory.map((item) => (
                <div
                  key={item.id}
                  style={{
                    padding: '12px 14px',
                    border: '1px solid var(--border-subtle)',
                    borderRadius: 8,
                    background: '#f8fafc',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                    <strong style={{ fontSize: 13.5 }}>{item.details?.title}</strong>
                    <span
                      style={{
                        fontSize: 11.5,
                        fontWeight: 700,
                        color: '#dc2626',
                        background: '#fee2e2',
                        padding: '2px 8px',
                        borderRadius: 999,
                      }}
                    >
                      {item.details?.recipientCount || 0} recipient(s)
                    </span>
                  </div>
                  <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginTop: 4, whiteSpace: 'pre-wrap' }}>
                    {item.details?.message}
                  </div>
                  <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 6 }}>
                    To: <strong>{item.details?.targetSummary}</strong> • By {item.details?.sentByName} ({item.details?.sentByRole}) • {formatDateTime(item.createdAt)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </AppShell>
  );
}
