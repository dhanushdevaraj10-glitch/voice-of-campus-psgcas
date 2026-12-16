import React, { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { CheckCheck, RefreshCw } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { formatDateTime } from '../components/StatusBadge';
import { useAuth } from '../context/AuthContext';
import { api } from '../api/client';

export function NotificationsPage() {
  const { accountType, setUnreadNotifications } = useAuth();
  const navigate = useNavigate();

  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadNotifications = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.getNotifications();
      setNotifications(res.notifications || []);
      setUnreadCount(res.unreadCount || 0);
      setUnreadNotifications(res.unreadCount || 0);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [setUnreadNotifications]);

  useEffect(() => {
    loadNotifications();
  }, [loadNotifications]);

  async function handleNotificationClick(n) {
    if (!n.isRead) {
      try {
        const res = await api.markNotificationRead(n.id);
        setUnreadCount(res.unreadCount);
        setUnreadNotifications(res.unreadCount);
        setNotifications((prev) => prev.map((item) => (item.id === n.id ? { ...item, isRead: true } : item)));
      } catch {
        // Ignore
      }
    }
    if (n.relatedEntityType === 'complaint' && n.relatedEntityId) {
      navigate(`/complaints/${n.relatedEntityId}`);
    } else if (n.relatedEntityType === 'feedback_form' && n.relatedEntityId) {
      navigate(accountType === 'admin' ? '/admin/feedback-forms' : `/feedback-forms/${n.relatedEntityId}`);
    } else if (n.relatedEntityType === 'feedback') {
      navigate(accountType === 'admin' ? '/admin/feedback' : '/my-feedback');
    }
  }

  async function handleMarkAllRead() {
    try {
      await api.markAllNotificationsRead();
      setUnreadCount(0);
      setUnreadNotifications(0);
      setNotifications((prev) => prev.map((item) => ({ ...item, isRead: true })));
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <AppShell
      title="Notifications"
      breadcrumb={accountType === 'admin' ? 'Admin Console / Notifications' : 'Portal / Notifications'}
      action={
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {unreadCount > 0 && (
            <button type="button" className="btn btn-primary btn-sm" onClick={handleMarkAllRead}>
              <CheckCheck size={15} />
              <span>Mark all read</span>
            </button>
          )}
          <button type="button" className="btn btn-secondary btn-sm" onClick={loadNotifications} disabled={loading}>
            <RefreshCw size={14} />
            <span>Refresh</span>
          </button>
        </div>
      }
    >
      {error && <div className="alert alert-error">{error}</div>}

      <div className="card">
        {loading ? null : notifications.length === 0 ? (
          <div className="empty-state-box">No notifications yet.</div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {notifications.map((n) => (
              <div
                key={n.id}
                onClick={() => handleNotificationClick(n)}
                style={{
                  padding: '12px 16px',
                  border: '1px solid var(--border-subtle)',
                  borderLeft: !n.isRead ? '3px solid #dc2626' : '1px solid var(--border-subtle)',
                  borderRadius: 8,
                  background: n.isRead ? '#ffffff' : '#fef2f2',
                  cursor: 'pointer',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                  <strong style={{ fontSize: 14, color: 'var(--text-primary)' }}>{n.title}</strong>
                  {!n.isRead && (
                    <span style={{ fontSize: 11, fontWeight: 700, color: '#dc2626' }}>NEW</span>
                  )}
                </div>
                <div style={{ fontSize: 13.5, color: 'var(--text-secondary)', marginTop: 4, whiteSpace: 'pre-wrap' }}>
                  {n.message}
                </div>
                <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 6 }}>
                  {formatDateTime(n.createdAt)}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </AppShell>
  );
}
