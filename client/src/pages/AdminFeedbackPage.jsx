import React, { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { Search, RefreshCw, FileSpreadsheet, Trash2 } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { StatusBadge, formatDateTime } from '../components/StatusBadge';
import { api } from '../api/client';

export function AdminFeedbackPage() {
  const [feedback, setFeedback] = useState([]);
  const [formResponses, setFormResponses] = useState([]);
  const [meta, setMeta] = useState({ feedbackCategories: [], feedbackStatuses: [] });
  const [filters, setFilters] = useState({ search: '', category: '', status: '', anonymous: '' });
  const [replyDrafts, setReplyDrafts] = useState({});
  const [statusDrafts, setStatusDrafts] = useState({});
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState(null);
  const [deletingFormId, setDeletingFormId] = useState(null);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  useEffect(() => {
    api.getMeta().then(setMeta).catch(() => {});
  }, []);

  const loadFeedback = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.getAdminFeedback(filters);
      const list = res.feedback || [];
      setFeedback(list);
      setFormResponses(res.formResponses || []);
      const sMap = {};
      const rMap = {};
      for (const f of list) {
        sMap[f.id] = f.status;
        rMap[f.id] = f.adminReply || '';
      }
      setStatusDrafts(sMap);
      setReplyDrafts(rMap);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    loadFeedback();
  }, [loadFeedback]);

  async function handleSave(item) {
    setSavingId(item.id);
    setError('');
    setSuccess('');
    try {
      const res = await api.updateAdminFeedback(item.id, {
        status: statusDrafts[item.id] || item.status,
        adminReply: replyDrafts[item.id] || '',
      });
      setFeedback((prev) => prev.map((f) => (f.id === item.id ? res.feedback : f)));
      setSuccess(`Updated ${item.feedbackCode} successfully.`);
    } catch (err) {
      setError(err.message);
    } finally {
      setSavingId(null);
    }
  }

  async function handleDeleteForm(item) {
    const confirmed = window.confirm(
      `Delete feedback form ${item.formCode} ("${item.formTitle}") and all its responses? This cannot be undone.`
    );
    if (!confirmed) return;

    setDeletingFormId(item.formId);
    setError('');
    setSuccess('');
    try {
      const res = await api.deleteFeedbackForm(item.formId);
      setFormResponses((prev) => prev.filter((r) => r.formId !== item.formId));
      setSuccess(res.message || `Deleted ${item.formCode}.`);
    } catch (err) {
      setError(err.message);
    } finally {
      setDeletingFormId(null);
    }
  }

  return (
    <AppShell
      title="Feedback Inbox"
      breadcrumb="Admin Console / Feedback"
      action={
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <Link to="/admin/feedback-forms" className="btn btn-primary btn-sm">
            <FileSpreadsheet size={15} />
            <span>Feedback Forms</span>
          </Link>
          <button type="button" className="btn btn-secondary btn-sm" onClick={loadFeedback} disabled={loading}>
            <RefreshCw size={15} />
            <span>Refresh</span>
          </button>
        </div>
      }
    >
      <div className="card" style={{ marginBottom: 16 }}>
        <div className="filter-grid">
          <div className="filter-search">
            <Search size={15} style={{ position: 'absolute', left: 10, top: 11, color: '#6c757d' }} />
            <input
              type="text"
              className="form-input"
              style={{ paddingLeft: 32 }}
              placeholder="Search feedback ID, roll no, title, or message..."
              value={filters.search}
              onChange={(e) => setFilters({ ...filters, search: e.target.value })}
            />
          </div>
          <select
            className="form-select"
            value={filters.category}
            onChange={(e) => setFilters({ ...filters, category: e.target.value })}
          >
            <option value="">All Categories</option>
            {meta.feedbackCategories.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
          <select
            className="form-select"
            value={filters.status}
            onChange={(e) => setFilters({ ...filters, status: e.target.value })}
          >
            <option value="">All Statuses</option>
            {meta.feedbackStatuses.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
          <select
            className="form-select"
            value={filters.anonymous}
            onChange={(e) => setFilters({ ...filters, anonymous: e.target.value })}
          >
            <option value="">All Privacy</option>
            <option value="true">Anonymous</option>
            <option value="false">Identified</option>
          </select>
        </div>
      </div>

      {error && <div className="alert alert-error">{error}</div>}
      {success && <div className="alert alert-success">{success}</div>}

      <div className="card" style={{ marginBottom: 18 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14, paddingBottom: 10, borderBottom: '1px solid var(--border-subtle)' }}>
          <h2 className="card-title" style={{ margin: 0 }}>
            Filled Feedback Form Responses ({formResponses.length})
          </h2>
          <Link to="/admin/feedback-forms" style={{ fontSize: 13, fontWeight: 600 }}>
            Manage Forms
          </Link>
        </div>
        {loading ? null : formResponses.length === 0 ? (
          <div className="empty-state-box">No filled feedback form responses match your filters.</div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {formResponses.map((r) => (
              <div
                key={r.id}
                style={{
                  padding: 16,
                  border: '1px solid var(--border-subtle)',
                  borderLeft: '3px solid var(--brand-blue)',
                  borderRadius: 8,
                  background: '#ffffff',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, flexWrap: 'wrap', marginBottom: 10 }}>
                  <div>
                    <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--brand-blue)' }}>{r.formCode}</span>
                    <h3 style={{ margin: '2px 0 4px', fontSize: 16 }}>{r.formTitle}</h3>
                    <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
                      {r.category} •{' '}
                      <strong style={{ color: 'var(--text-primary)' }}>
                        Roll No: {r.submittedBy?.rollNumber || 'Unknown'}
                      </strong>
                      {r.submittedBy?.fullName ? ` (${r.submittedBy.fullName})` : ''} • {formatDateTime(r.createdAt)}
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                    <span className="status-badge status-Submitted">
                      Roll No: {r.submittedBy?.rollNumber || 'Unknown'}
                    </span>
                    <span className="status-badge status-Resolved">Form Response</span>
                    <button
                      type="button"
                      className="btn btn-sm btn-danger"
                      onClick={() => handleDeleteForm(r)}
                      disabled={deletingFormId === r.formId}
                    >
                      <Trash2 size={13} />
                      <span>{deletingFormId === r.formId ? 'Deleting...' : 'Delete Form'}</span>
                    </button>
                  </div>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 8, padding: '10px 12px', background: '#f8fafc', borderRadius: 6 }}>
                  {r.answers.map((a, idx) => (
                    <div key={a.id || idx} style={{ fontSize: 13.5 }}>
                      <div style={{ fontWeight: 600, color: 'var(--text-primary)' }}>
                        {idx + 1}. {a.label}
                      </div>
                      <div style={{ color: 'var(--text-secondary)', marginTop: 2, whiteSpace: 'pre-wrap' }}>
                        {Array.isArray(a.value)
                          ? a.value.join(', ') || '—'
                          : a.value !== undefined && a.value !== null && a.value !== ''
                            ? a.type === 'rating'
                              ? `${a.value} / 5 ★`
                              : String(a.value)
                            : '—'}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="card">
        <div style={{ marginBottom: 14, paddingBottom: 10, borderBottom: '1px solid var(--border-subtle)' }}>
          <h2 className="card-title" style={{ margin: 0 }}>
            Student General Feedback ({feedback.length})
          </h2>
        </div>
        {loading ? null : feedback.length === 0 ? (
          <div className="empty-state-box">No general feedback submissions match your filters.</div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {feedback.map((f) => (
              <div
                key={f.id}
                style={{
                  padding: 16,
                  border: '1px solid var(--border-subtle)',
                  borderRadius: 8,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, flexWrap: 'wrap' }}>
                  <div>
                    <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--brand-blue)' }}>{f.feedbackCode}</span>
                    <h3 style={{ margin: '2px 0 4px', fontSize: 16 }}>{f.title}</h3>
                    <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
                      {f.category} •{' '}
                      {f.submittedBy?.isAnonymous
                        ? 'Anonymous Student'
                        : `${f.submittedBy?.rollNumber} (${f.submittedBy?.fullName})`}{' '}
                      • {formatDateTime(f.createdAt)}
                    </div>
                  </div>
                  <StatusBadge status={f.status} />
                </div>

                <p style={{ margin: '10px 0 14px', whiteSpace: 'pre-wrap' }}>{f.message}</p>

                <div className="feedback-reply-bar">
                  <select
                    className="form-select"
                    value={statusDrafts[f.id] || f.status}
                    onChange={(e) => setStatusDrafts({ ...statusDrafts, [f.id]: e.target.value })}
                  >
                    {meta.feedbackStatuses.map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>

                  <input
                    type="text"
                    className="form-input"
                    placeholder="Official admin reply / acknowledgement (notifies student)..."
                    value={replyDrafts[f.id] ?? ''}
                    onChange={(e) => setReplyDrafts({ ...replyDrafts, [f.id]: e.target.value })}
                  />

                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    disabled={savingId === f.id}
                    onClick={() => handleSave(f)}
                  >
                    {savingId === f.id ? 'Saving...' : 'Save & Notify'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </AppShell>
  );
}
