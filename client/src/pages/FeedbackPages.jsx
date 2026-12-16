import React, { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { MessageSquarePlus, ShieldCheck } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { StatusBadge, formatDateTime } from '../components/StatusBadge';
import { api } from '../api/client';

export function SubmitFeedbackPage() {
  const navigate = useNavigate();
  const [categories, setCategories] = useState([]);
  const [form, setForm] = useState({
    title: '',
    category: '',
    message: '',
    isAnonymous: true,
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    api.getMeta()
      .then((m) => {
        const cats = m.feedbackCategories || [];
        setCategories(cats);
        setForm((prev) => ({ ...prev, category: prev.category || cats[0] || '' }));
      })
      .catch((err) => setError(err.message));
  }, []);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await api.submitFeedback(form);
      navigate('/my-feedback');
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AppShell title="Submit Feedback" breadcrumb="Dashboard / Submit Feedback">
      <div className="card">
        <h2 className="card-title">Share Campus Feedback or Suggestions</h2>
        <p style={{ marginTop: 0, color: 'var(--text-secondary)', fontSize: 13 }}>
          Feedback and suggestions are stored separately from formal complaints to help improve PSG CAS academics, campus facilities, and student services.
        </p>

        {error && <div className="alert alert-error">{error}</div>}

        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label className="form-label">Feedback Title *</label>
            <input
              type="text"
              className="form-input"
              placeholder="e.g. Extended Library Hours During Semester Exams"
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              minLength={4}
              maxLength={150}
              required
            />
          </div>

          <div className="form-group">
            <label className="form-label">Category *</label>
            <select
              className="form-select"
              value={form.category}
              onChange={(e) => setForm({ ...form, category: e.target.value })}
              required
            >
              {categories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div className="form-group">
            <label className="form-label">Detailed Message *</label>
            <textarea
              className="form-textarea"
              rows={5}
              placeholder="Write your constructive feedback or suggestion (min 10 characters)..."
              value={form.message}
              onChange={(e) => setForm({ ...form, message: e.target.value })}
              minLength={10}
              maxLength={4000}
              required
            />
          </div>

          <div
            className="form-group"
            style={{
              padding: '12px 14px',
              borderRadius: 6,
              background: '#f8fafc',
              border: '1px solid var(--border-color)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10 }}>
              <ShieldCheck size={16} color="var(--brand-blue)" style={{ marginTop: 2, flexShrink: 0 }} />
              <div>
                <div style={{ fontWeight: 600 }}>Confidential Submission (Student Details Hidden)</div>
                <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginTop: 2 }}>
                  Your name, roll number, email, and personal details are never visible to Super Admin, Admin, or Department Admin.
                </div>
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', gap: 10 }}>
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              {submitting ? 'Submitting...' : 'Submit Feedback'}
            </button>
            <button type="button" className="btn btn-secondary" onClick={() => navigate('/my-feedback')}>
              Cancel
            </button>
          </div>
        </form>
      </div>
    </AppShell>
  );
}

export function MyFeedbackPage() {
  const navigate = useNavigate();
  const [items, setItems] = useState([]);
  const [assignedForms, setAssignedForms] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadFeedback = useCallback(async () => {
    setLoading(true);
    try {
      const [res, formsRes] = await Promise.all([api.getMyFeedback(), api.getAssignedFeedbackForms()]);
      setItems(res.feedback || []);
      setAssignedForms(formsRes.forms || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadFeedback();
  }, [loadFeedback]);

  return (
    <AppShell
      title="My Feedback"
      breadcrumb="Dashboard / My Feedback"
      action={
        <button type="button" className="btn btn-primary" onClick={() => navigate('/submit-feedback')}>
          <MessageSquarePlus size={16} />
          <span>New Feedback</span>
        </button>
      }
    >
      {error && <div className="alert alert-error">{error}</div>}

      <div className="card" style={{ marginBottom: 18 }}>
        <h2 className="card-title">Feedback Forms Sent to You ({assignedForms.length})</h2>
        {loading ? (
          <p style={{ color: 'var(--text-muted)' }}>Loading assigned forms...</p>
        ) : assignedForms.length === 0 ? (
          <div className="empty-state-box">No feedback forms have been assigned to you yet.</div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {assignedForms.map((f) => (
              <div
                key={f.id}
                style={{
                  padding: 16,
                  border: '1px solid var(--border-subtle)',
                  borderLeft: f.hasSubmitted ? '3px solid var(--success)' : '3px solid var(--brand-blue)',
                  borderRadius: 8,
                  background: '#ffffff',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 14,
                  flexWrap: 'wrap',
                }}
              >
                <div>
                  <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--brand-blue)' }}>{f.formCode}</span>
                  <h3 style={{ margin: '2px 0 4px', fontSize: 16 }}>{f.title}</h3>
                  {f.description && (
                    <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 4 }}>{f.description}</div>
                  )}
                  <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                    {f.category} • {f.questions?.length || 0} question(s) • Sent by {f.createdByAdminName} • {formatDateTime(f.createdAt)}
                  </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <span className={`status-badge ${f.hasSubmitted ? 'status-Resolved' : f.isActive ? 'status-Submitted' : 'status-Closed'}`}>
                    {f.hasSubmitted ? 'Submitted' : f.isActive ? 'Pending' : 'Closed'}
                  </span>
                  <button
                    type="button"
                    className={`btn btn-sm ${f.hasSubmitted ? 'btn-secondary' : 'btn-primary'}`}
                    onClick={() => navigate(`/feedback-forms/${f.id}`)}
                  >
                    {f.hasSubmitted ? 'View Response' : 'Fill Form'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="card">
        <h2 className="card-title">My General Feedback ({items.length})</h2>
        {loading ? (
          <p style={{ color: 'var(--text-muted)' }}>Loading your feedback...</p>
        ) : items.length === 0 ? (
          <div className="empty-state-box">You have not submitted any general feedback yet. Click <strong>New Feedback</strong> above to share your own feedback anytime.</div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {items.map((f) => (
              <div
                key={f.id}
                style={{
                  padding: 16,
                  border: '1px solid var(--border-subtle)',
                  borderRadius: 8,
                  background: '#ffffff',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                  <div>
                    <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--brand-blue)' }}>{f.feedbackCode}</span>
                    <h3 style={{ margin: '2px 0 4px', fontSize: 16 }}>{f.title}</h3>
                    <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                      {f.category} • {formatDateTime(f.createdAt)} {f.isAnonymous ? '• Anonymous' : ''}
                    </div>
                  </div>
                  <StatusBadge status={f.status} />
                </div>
                <p style={{ margin: '10px 0 0', whiteSpace: 'pre-wrap' }}>{f.message}</p>
                {f.adminReply && (
                  <div className="alert alert-info" style={{ marginTop: 12, marginBottom: 0 }}>
                    <strong>Admin Response ({f.repliedByAdminName || 'Admin'}):</strong> {f.adminReply}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </AppShell>
  );
}
