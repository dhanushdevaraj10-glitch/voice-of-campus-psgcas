import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { FilePlus2, MessageSquarePlus, ArrowRight, ClipboardList, Clock, CheckCircle2, MessageSquare } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { StatusBadge, formatDateTime } from '../components/StatusBadge';
import { useAuth } from '../context/AuthContext';
import { api } from '../api/client';

export function StudentDashboardPage() {
  const { user, setUnreadNotifications } = useAuth();
  const navigate = useNavigate();

  const [complaints, setComplaints] = useState([]);
  const [feedback, setFeedback] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    Promise.all([api.getMyComplaints(), api.getMyFeedback(), api.getNotifications()])
      .then(([cRes, fRes, nRes]) => {
        if (!active) return;
        setComplaints(cRes.complaints || []);
        setFeedback(fRes.feedback || []);
        setNotifications(nRes.notifications || []);
        setUnreadNotifications(nRes.unreadCount || 0);
      })
      .catch((err) => {
        if (active) setError(err.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    let source = null;
    if (typeof EventSource !== 'undefined') {
      source = new EventSource('/api/notifications/stream', { withCredentials: true });
      source.addEventListener('notification', (event) => {
        if (!active) return;
        try {
          const payload = JSON.parse(event.data || '{}');
          if (payload.notification) {
            setNotifications((prev) => [payload.notification, ...prev.filter((n) => n.id !== payload.notification.id)]);
          }
        } catch {
          // Ignore malformed event
        }
      });
    }

    const timer = setInterval(async () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      try {
        const nRes = await api.getNotifications();
        if (!active) return;
        setNotifications(nRes.notifications || []);
        setUnreadNotifications(nRes.unreadCount || 0);
      } catch {
        // Ignore transient poll errors
      }
    }, 30000);

    return () => {
      active = false;
      if (source) source.close();
      clearInterval(timer);
    };
  }, [setUnreadNotifications]);

  const activeCount = complaints.filter((c) => !['Resolved', 'Closed', 'Rejected'].includes(c.status)).length;
  const resolvedCount = complaints.filter((c) => ['Resolved', 'Closed'].includes(c.status)).length;

  return (
    <AppShell hideHeaderCard>
      <div className="dashboard-hero-bar">
        <div className="greeting-banner" style={{ margin: 0 }}>
          Hi, {user?.rollNumber}! 👋
        </div>
        <div className="dashboard-hero-actions">
          <button type="button" className="btn btn-primary" onClick={() => navigate('/submit-complaint')}>
            <FilePlus2 size={16} />
            <span>Submit Complaint</span>
          </button>
          <button type="button" className="btn btn-secondary" onClick={() => navigate('/submit-feedback')}>
            <MessageSquarePlus size={16} />
            <span>Submit Feedback</span>
          </button>
        </div>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      <div className="stats-grid">
        <div className="stat-card" style={{ '--stat-accent': '#0f6cbf' }}>
          <div className="stat-card-top">
            <div className="stat-label">My Complaints</div>
            <span className="stat-icon-badge" style={{ background: '#e0edff', color: '#0f6cbf' }}>
              <ClipboardList size={16} />
            </span>
          </div>
          <div className="stat-value">{loading ? '—' : complaints.length}</div>
        </div>
        <div className="stat-card" style={{ '--stat-accent': '#ea580c' }}>
          <div className="stat-card-top">
            <div className="stat-label">In Progress / Open</div>
            <span className="stat-icon-badge" style={{ background: '#ffedd5', color: '#ea580c' }}>
              <Clock size={16} />
            </span>
          </div>
          <div className="stat-value" style={{ color: '#ea580c' }}>
            {loading ? '—' : activeCount}
          </div>
        </div>
        <div className="stat-card" style={{ '--stat-accent': '#16a34a' }}>
          <div className="stat-card-top">
            <div className="stat-label">Resolved / Closed</div>
            <span className="stat-icon-badge" style={{ background: '#dcfce7', color: '#16a34a' }}>
              <CheckCircle2 size={16} />
            </span>
          </div>
          <div className="stat-value" style={{ color: 'var(--success)' }}>
            {loading ? '—' : resolvedCount}
          </div>
        </div>
        <div className="stat-card" style={{ '--stat-accent': '#7c3aed' }}>
          <div className="stat-card-top">
            <div className="stat-label">Feedback Submitted</div>
            <span className="stat-icon-badge" style={{ background: '#ede9fe', color: '#7c3aed' }}>
              <MessageSquare size={16} />
            </span>
          </div>
          <div className="stat-value">{loading ? '—' : feedback.length}</div>
        </div>
      </div>

      <div className="two-col">
        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14, paddingBottom: 10, borderBottom: '1px solid var(--border-subtle)' }}>
            <h2 className="card-title" style={{ margin: 0 }}>Recent Complaints</h2>
            <Link to="/my-complaints" style={{ fontSize: 13, fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
              View all <ArrowRight size={14} />
            </Link>
          </div>

          {loading ? null : complaints.length === 0 ? (
            <div className="empty-state-box">
              You have not submitted any complaints yet. Click <strong>Submit Complaint</strong> above to report an issue.
            </div>
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>ID</th>
                    <th>Title</th>
                    <th>Department</th>
                    <th>Status</th>
                    <th>Submitted</th>
                  </tr>
                </thead>
                <tbody>
                  {complaints.slice(0, 6).map((c) => (
                    <tr key={c.id}>
                      <td>
                        <Link to={`/complaints/${c.id}`} style={{ fontWeight: 600 }}>
                          {c.complaintCode}
                        </Link>
                      </td>
                      <td>
                        <Link to={`/complaints/${c.id}`} style={{ color: 'var(--text-primary)', fontWeight: 500 }}>
                          {c.title}
                        </Link>
                        {c.isAnonymous && (
                          <span style={{ marginLeft: 6, fontSize: 11, color: 'var(--text-muted)' }}>(Anonymous)</span>
                        )}
                      </td>
                      <td>{c.assignedDepartmentName || c.departmentName}</td>
                      <td>
                        <StatusBadge status={c.status} />
                      </td>
                      <td style={{ whiteSpace: 'nowrap', color: 'var(--text-secondary)' }}>
                        {formatDateTime(c.createdAt)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="card">
          <div style={{ marginBottom: 14, paddingBottom: 10, borderBottom: '1px solid var(--border-subtle)' }}>
            <h2 className="card-title" style={{ margin: 0 }}>Recent Notifications</h2>
          </div>
          {loading ? null : notifications.length === 0 ? (
            <div className="empty-state-box">No notifications yet.</div>
          ) : (
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: 10,
                maxHeight: 205,
                overflowY: 'auto',
                paddingRight: 4,
              }}
            >
              {notifications.map((n) => (
                <div
                  key={n.id}
                  onClick={async () => {
                    if (!n.isRead) {
                      try {
                        const res = await api.markNotificationRead(n.id);
                        setUnreadNotifications(res.unreadCount);
                        setNotifications((prev) =>
                          prev.map((item) => (item.id === n.id ? { ...item, isRead: true } : item))
                        );
                      } catch {
                        // Ignore
                      }
                    }
                    if (n.relatedEntityType === 'complaint' && n.relatedEntityId) {
                      navigate(`/complaints/${n.relatedEntityId}`);
                    } else if (n.relatedEntityType === 'feedback_form' && n.relatedEntityId) {
                      navigate(`/feedback-forms/${n.relatedEntityId}`);
                    } else if (n.relatedEntityType === 'feedback') {
                      navigate('/my-feedback');
                    }
                  }}
                  style={{
                    padding: '10px 12px',
                    border: '1px solid var(--border-subtle)',
                    borderLeft: !n.isRead ? '3px solid #dc2626' : '1px solid var(--border-subtle)',
                    borderRadius: 6,
                    background: n.isRead ? '#ffffff' : '#fef2f2',
                    cursor: 'pointer',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                    <div style={{ fontWeight: 600, fontSize: 13 }}>{n.title}</div>
                    {!n.isRead && (
                      <span style={{ fontSize: 11, fontWeight: 700, color: '#dc2626' }}>NEW</span>
                    )}
                  </div>
                  <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginTop: 2, whiteSpace: 'pre-wrap' }}>
                    {n.message}
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 4 }}>{formatDateTime(n.createdAt)}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </AppShell>
  );
}
