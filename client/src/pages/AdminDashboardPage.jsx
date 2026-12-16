import React, { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { RefreshCw, ArrowRight, ClipboardList, Clock, CheckCircle2, MessageSquare, Users } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { StatusBadge, formatDateTime } from '../components/StatusBadge';
import { useAuth } from '../context/AuthContext';
import { api } from '../api/client';

export function AdminDashboardPage() {
  const { user } = useAuth();
  const [stats, setStats] = useState(null);
  const [recentComplaints, setRecentComplaints] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [sRes, cRes] = await Promise.all([api.getAdminStats(), api.getAdminComplaints()]);
      setStats(sRes);
      setRecentComplaints((cRes.complaints || []).slice(0, 8));
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  return (
    <AppShell hideHeaderCard>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 14,
          flexWrap: 'wrap',
          marginBottom: 18,
        }}
      >
        <div className="greeting-banner" style={{ margin: 0 }}>
          Hi, {user?.username}! 👋
        </div>
        <button type="button" className="btn btn-secondary" onClick={loadData} disabled={loading}>
          <RefreshCw size={15} />
          <span>Refresh Data</span>
        </button>
      </div>
      {error && <div className="alert alert-error">{error}</div>}

      <div className="stats-grid">
        <div className="stat-card" style={{ '--stat-accent': '#0f6cbf' }}>
          <div className="stat-card-top">
            <div className="stat-label">Total Complaints</div>
            <span className="stat-icon-badge" style={{ background: '#e0edff', color: '#0f6cbf' }}>
              <ClipboardList size={16} />
            </span>
          </div>
          <div className="stat-value">{stats ? stats.totals.complaints : '—'}</div>
        </div>
        <div className="stat-card" style={{ '--stat-accent': '#ea580c' }}>
          <div className="stat-card-top">
            <div className="stat-label">Open / Active</div>
            <span className="stat-icon-badge" style={{ background: '#ffedd5', color: '#ea580c' }}>
              <Clock size={16} />
            </span>
          </div>
          <div className="stat-value" style={{ color: '#ea580c' }}>
            {stats ? stats.totals.openComplaints : '—'}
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
            {stats ? stats.totals.resolvedComplaints : '—'}
          </div>
        </div>
        <div className="stat-card" style={{ '--stat-accent': '#7c3aed' }}>
          <div className="stat-card-top">
            <div className="stat-label">Feedback Received</div>
            <span className="stat-icon-badge" style={{ background: '#ede9fe', color: '#7c3aed' }}>
              <MessageSquare size={16} />
            </span>
          </div>
          <div className="stat-value">{stats ? stats.totals.feedback : '—'}</div>
        </div>
        <div className="stat-card" style={{ '--stat-accent': '#0d9488' }}>
          <div className="stat-card-top">
            <div className="stat-label">Registered Students</div>
            <span className="stat-icon-badge" style={{ background: '#ccfbf1', color: '#0d9488' }}>
              <Users size={16} />
            </span>
          </div>
          <div className="stat-value">{stats ? stats.totals.students : '—'}</div>
        </div>
      </div>

      <div className="two-col">
        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <h2 className="card-title" style={{ margin: 0 }}>Latest Student Complaints</h2>
            <Link to="/admin/complaints" style={{ fontSize: 13, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
              Manage queue <ArrowRight size={14} />
            </Link>
          </div>
          {loading ? null : recentComplaints.length === 0 ? (
            <p style={{ color: 'var(--text-muted)' }}>No complaints have been submitted yet.</p>
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>ID</th>
                    <th>Title</th>
                    <th>Submitted By</th>
                    <th>Status</th>
                    <th>Date</th>
                  </tr>
                </thead>
                <tbody>
                  {recentComplaints.map((c) => (
                    <tr key={c.id}>
                      <td>
                        <Link to={`/complaints/${c.id}`} style={{ fontWeight: 700 }}>
                          {c.complaintCode}
                        </Link>
                      </td>
                      <td>
                        <Link to={`/complaints/${c.id}`} style={{ color: 'var(--text-primary)', fontWeight: 500 }}>
                          {c.title}
                        </Link>
                        <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                          {c.category} • {c.assignedDepartmentName || c.departmentName}
                        </div>
                      </td>
                      <td>
                        {c.submittedBy?.isAnonymous ? (
                          <span style={{ color: 'var(--text-muted)', fontStyle: 'italic' }}>Anonymous Student</span>
                        ) : (
                          <span>{c.submittedBy?.rollNumber}</span>
                        )}
                      </td>
                      <td><StatusBadge status={c.status} /></td>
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

        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          <div className="card">
            <h2 className="card-title">Complaints by Status</h2>
            {!stats ? (
              <p style={{ color: 'var(--text-muted)' }}>Loading...</p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {Object.entries(stats.byStatus).map(([status, count]) => (
                  <div key={status} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <StatusBadge status={status} />
                    <strong>{count}</strong>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="card">
            <h2 className="card-title">Submissions by Category</h2>
            {!stats || Object.keys(stats.byCategory).length === 0 ? (
              <p style={{ color: 'var(--text-muted)' }}>No category data yet.</p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {Object.entries(stats.byCategory).map(([cat, count]) => (
                  <div key={cat} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13.5 }}>
                    <span>{cat}</span>
                    <strong>{count}</strong>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </AppShell>
  );
}
