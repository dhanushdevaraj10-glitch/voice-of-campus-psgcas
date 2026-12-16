import React, { useEffect, useState, useCallback } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, ShieldCheck, Star } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { formatDateTime } from '../components/StatusBadge';
import { api } from '../api/client';

export function FillFeedbackFormPage() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [form, setForm] = useState(null);
  const [answers, setAnswers] = useState({});
  const [isAnonymous, setIsAnonymous] = useState(false);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const loadForm = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.getFeedbackFormDetail(id);
      const f = res.form;
      setForm(f);
      if (f.myResponse) {
        setAnswers(f.myResponse.answers || {});
        setIsAnonymous(Boolean(f.myResponse.isAnonymous));
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadForm();
  }, [loadForm]);

  function toggleCheckbox(qId, option) {
    setAnswers((prev) => {
      const current = Array.isArray(prev[qId]) ? prev[qId] : [];
      const next = current.includes(option) ? current.filter((o) => o !== option) : [...current, option];
      return { ...prev, [qId]: next };
    });
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setSuccess('');
    setSubmitting(true);
    try {
      const res = await api.submitFeedbackFormResponse(id, { answers, isAnonymous });
      setSuccess(res.message);
      await loadForm();
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  const readOnly = Boolean(form?.hasSubmitted || !form?.isActive);

  return (
    <AppShell
      title={form ? form.title : 'Feedback Form'}
      breadcrumb="Dashboard / My Feedback / Form"
      action={
        <button type="button" className="btn btn-secondary" onClick={() => navigate('/my-feedback')}>
          <ArrowLeft size={16} />
          <span>Back to My Feedback</span>
        </button>
      }
    >
      {error && <div className="alert alert-error">{error}</div>}
      {success && <div className="alert alert-success">{success}</div>}

      {loading ? null : !form ? (
        <div className="card">Form not available.</div>
      ) : (
        <form onSubmit={handleSubmit}>
          <div className="card" style={{ borderTop: '6px solid var(--brand-blue)', marginBottom: 16 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10, flexWrap: 'wrap' }}>
              <div>
                <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--brand-blue)' }}>{form.formCode}</span>
                <h2 style={{ margin: '4px 0 6px', fontSize: 21 }}>{form.title}</h2>
              </div>
              {form.hasSubmitted ? (
                <span className="status-badge status-Resolved">
                  <CheckCircle2 size={13} style={{ marginRight: 4 }} /> Submitted
                </span>
              ) : !form.isActive ? (
                <span className="status-badge status-Closed">Closed</span>
              ) : (
                <span className="status-badge status-Submitted">Open</span>
              )}
            </div>
            {form.description && (
              <p style={{ margin: '6px 0 8px', color: 'var(--text-secondary)', whiteSpace: 'pre-wrap' }}>
                {form.description}
              </p>
            )}
            <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
              {form.category} • Sent by {form.createdByAdminName} • {formatDateTime(form.createdAt)}
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 14, marginBottom: 16 }}>
            {form.questions.map((q, idx) => {
              const val = answers[q.id];
              return (
                <div key={q.id} className="card">
                  <label className="form-label" style={{ fontSize: 14.5, marginBottom: 10 }}>
                    {idx + 1}. {q.label} {q.required && <span style={{ color: 'var(--danger)' }}>*</span>}
                  </label>

                  {q.type === 'short_text' && (
                    <input
                      type="text"
                      className="form-input"
                      placeholder="Your answer"
                      value={val || ''}
                      onChange={(e) => setAnswers({ ...answers, [q.id]: e.target.value })}
                      disabled={readOnly}
                      required={q.required}
                    />
                  )}

                  {q.type === 'long_text' && (
                    <textarea
                      className="form-textarea"
                      rows={4}
                      placeholder="Your detailed answer..."
                      value={val || ''}
                      onChange={(e) => setAnswers({ ...answers, [q.id]: e.target.value })}
                      disabled={readOnly}
                      required={q.required}
                    />
                  )}

                  {q.type === 'multiple_choice' && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                      {q.options.map((opt) => (
                        <label key={opt} style={{ display: 'flex', alignItems: 'center', gap: 9, cursor: readOnly ? 'default' : 'pointer' }}>
                          <input
                            type="radio"
                            name={`q_${q.id}`}
                            value={opt}
                            checked={val === opt}
                            onChange={() => setAnswers({ ...answers, [q.id]: opt })}
                            disabled={readOnly}
                            required={q.required}
                          />
                          <span>{opt}</span>
                        </label>
                      ))}
                    </div>
                  )}

                  {q.type === 'checkboxes' && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                      {q.options.map((opt) => (
                        <label key={opt} style={{ display: 'flex', alignItems: 'center', gap: 9, cursor: readOnly ? 'default' : 'pointer' }}>
                          <input
                            type="checkbox"
                            checked={Array.isArray(val) && val.includes(opt)}
                            onChange={() => toggleCheckbox(q.id, opt)}
                            disabled={readOnly}
                          />
                          <span>{opt}</span>
                        </label>
                      ))}
                    </div>
                  )}

                  {q.type === 'dropdown' && (
                    <select
                      className="form-select"
                      value={val || ''}
                      onChange={(e) => setAnswers({ ...answers, [q.id]: e.target.value })}
                      disabled={readOnly}
                      required={q.required}
                    >
                      <option value="">Select an option...</option>
                      {q.options.map((opt) => (
                        <option key={opt} value={opt}>{opt}</option>
                      ))}
                    </select>
                  )}

                  {q.type === 'rating' && (
                    <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                      {[1, 2, 3, 4, 5].map((star) => {
                        const active = Number(val) >= star;
                        return (
                          <button
                            key={star}
                            type="button"
                            disabled={readOnly}
                            onClick={() => setAnswers({ ...answers, [q.id]: star })}
                            style={{
                              border: '1px solid var(--border-color)',
                              background: active ? '#fef3c7' : '#ffffff',
                              color: active ? '#d97706' : '#94a3b8',
                              borderRadius: 8,
                              padding: '8px 12px',
                              cursor: readOnly ? 'default' : 'pointer',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 4,
                              fontWeight: 700,
                            }}
                          >
                            <Star size={16} fill={active ? '#f59e0b' : 'none'} />
                            <span>{star}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {!form.hasSubmitted && form.isActive && (
            <div className="card">
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 14, color: 'var(--text-secondary)', fontSize: 13 }}>
                <ShieldCheck size={15} color="var(--brand-blue)" />
                <span>Your student Roll Number will be included with your response so administrators can identify your submission.</span>
              </div>
              <button type="submit" className="btn btn-primary" disabled={submitting}>
                {submitting ? 'Submitting Response...' : 'Submit Feedback Form'}
              </button>
            </div>
          )}
        </form>
      )}
    </AppShell>
  );
}
