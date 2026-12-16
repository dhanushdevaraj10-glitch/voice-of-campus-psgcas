import React, { useEffect, useState, useCallback } from 'react';
import {
  Plus,
  Trash2,
  ArrowUp,
  ArrowDown,
  Copy,
  Send,
  Users,
  UserCheck,
  Building2,
  ClipboardCheck,
  RefreshCw,
  Eye,
  Lock,
  Unlock,
} from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { formatDateTime } from '../components/StatusBadge';
import { api } from '../api/client';

const QUESTION_TYPE_OPTIONS = [
  { value: 'short_text', label: 'Short Answer' },
  { value: 'long_text', label: 'Paragraph' },
  { value: 'multiple_choice', label: 'Multiple Choice' },
  { value: 'checkboxes', label: 'Checkboxes' },
  { value: 'dropdown', label: 'Dropdown' },
  { value: 'rating', label: 'Star Rating (1–5)' },
];

function makeNewQuestion(type = 'short_text') {
  return {
    id: `q_${Math.random().toString(36).slice(2, 10)}`,
    label: '',
    type,
    required: true,
    options: ['Option 1', 'Option 2'],
  };
}

export function AdminFeedbackFormsPage() {
  const [tab, setTab] = useState('builder'); // 'builder' | 'forms' | 'responses'
  const [categories, setCategories] = useState([]);
  const [students, setStudents] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [forms, setForms] = useState([]);

  // Builder state
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('');
  const [allowAnonymous] = useState(false);
  const [targetType, setTargetType] = useState('all_students');
  const [departmentId, setDepartmentId] = useState('');
  const [selectedStudentIds, setSelectedStudentIds] = useState([]);
  const [studentSearch, setStudentSearch] = useState('');
  const [questions, setQuestions] = useState([
    { ...makeNewQuestion('rating'), label: 'Overall satisfaction with the topic / session' },
    { ...makeNewQuestion('long_text'), label: 'Additional comments or suggestions', required: false },
  ]);

  // Responses view
  const [activeFormDetail, setActiveFormDetail] = useState(null);
  const [activeResponses, setActiveResponses] = useState([]);

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const loadInitial = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [mRes, sRes, dRes, fRes] = await Promise.all([
        api.getMeta(),
        api.getAdminStudents(),
        api.getAdminDepartments(),
        api.getAdminFeedbackForms(),
      ]);
      const cats = mRes.feedbackCategories || [];
      const activeStudents = (sRes.students || []).filter((s) => s.isActive);
      const activeDepts = (dRes.departments || []).filter((d) => d.isActive);
      setCategories(cats);
      setStudents(activeStudents);
      setDepartments(activeDepts);
      setForms(fRes.forms || []);
      setCategory((prev) => prev || cats[0] || '');
      if (activeDepts.length > 0) setDepartmentId((prev) => prev || activeDepts[0].id);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadInitial();
  }, [loadInitial]);

  const filteredStudents = students.filter((s) => {
    const q = studentSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      s.rollNumber.toLowerCase().includes(q) ||
      s.fullName.toLowerCase().includes(q) ||
      (s.email || '').toLowerCase().includes(q)
    );
  });

  function updateQuestion(idx, patch) {
    setQuestions((prev) => prev.map((q, i) => (i === idx ? { ...q, ...patch } : q)));
  }

  function moveQuestion(idx, dir) {
    const nextIdx = idx + dir;
    if (nextIdx < 0 || nextIdx >= questions.length) return;
    setQuestions((prev) => {
      const copy = [...prev];
      const [item] = copy.splice(idx, 1);
      copy.splice(nextIdx, 0, item);
      return copy;
    });
  }

  function duplicateQuestion(idx) {
    setQuestions((prev) => {
      const orig = prev[idx];
      const dup = {
        ...orig,
        id: `q_${Math.random().toString(36).slice(2, 10)}`,
        options: [...(orig.options || [])],
      };
      const copy = [...prev];
      copy.splice(idx + 1, 0, dup);
      return copy;
    });
  }

  function removeQuestion(idx) {
    if (questions.length <= 1) return;
    setQuestions((prev) => prev.filter((_, i) => i !== idx));
  }

  function updateOption(qIdx, optIdx, value) {
    const q = questions[qIdx];
    const nextOpts = q.options.map((o, i) => (i === optIdx ? value : o));
    updateQuestion(qIdx, { options: nextOpts });
  }

  function addOption(qIdx) {
    const q = questions[qIdx];
    updateQuestion(qIdx, { options: [...q.options, `Option ${q.options.length + 1}`] });
  }

  function removeOption(qIdx, optIdx) {
    const q = questions[qIdx];
    if (q.options.length <= 2) return;
    updateQuestion(qIdx, { options: q.options.filter((_, i) => i !== optIdx) });
  }

  async function handleCreateForm(e) {
    e.preventDefault();
    setError('');
    setSuccess('');

    if (targetType === 'specific_students' && selectedStudentIds.length === 0) {
      setError('Please select at least one student.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.createFeedbackForm({
        title,
        description,
        category,
        allowAnonymous,
        targetType,
        departmentId: targetType === 'department_students' ? departmentId : undefined,
        studentIds: targetType === 'specific_students' ? selectedStudentIds : undefined,
        questions,
      });
      setSuccess(res.message);
      setTitle('');
      setDescription('');
      setSelectedStudentIds([]);
      setQuestions([makeNewQuestion('short_text')]);
      const fRes = await api.getAdminFeedbackForms();
      setForms(fRes.forms || []);
      setTab('forms');
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  async function openResponses(formId) {
    setError('');
    try {
      const res = await api.getAdminFeedbackFormDetail(formId);
      setActiveFormDetail(res.form);
      setActiveResponses(res.responses || []);
      setTab('responses');
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleToggleFormStatus(form) {
    setError('');
    try {
      const res = await api.toggleFeedbackFormStatus(form.id, !form.isActive);
      setForms((prev) => prev.map((f) => (f.id === form.id ? { ...f, isActive: res.form.isActive } : f)));
      if (activeFormDetail?.id === form.id) {
        setActiveFormDetail((prev) => ({ ...prev, isActive: res.form.isActive }));
      }
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleDeleteForm(form) {
    const confirmed = window.confirm(
      `Delete feedback form ${form.formCode} ("${form.title}") and all its responses? This cannot be undone.`
    );
    if (!confirmed) return;

    setError('');
    setSuccess('');
    try {
      const res = await api.deleteFeedbackForm(form.id);
      setForms((prev) => prev.filter((f) => f.id !== form.id));
      if (activeFormDetail?.id === form.id) {
        setActiveFormDetail(null);
        setActiveResponses([]);
        setTab('forms');
      }
      setSuccess(res.message || `Deleted ${form.formCode}.`);
    } catch (err) {
      setError(err.message);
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
      title="Feedback Forms"
      breadcrumb="Admin Console / Feedback Forms"
      action={
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button
            type="button"
            className={`btn btn-sm ${tab === 'builder' ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => setTab('builder')}
          >
            <Plus size={15} />
            <span>Create Form</span>
          </button>
          <button
            type="button"
            className={`btn btn-sm ${tab === 'forms' || tab === 'responses' ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => setTab('forms')}
          >
            <ClipboardCheck size={15} />
            <span>Sent Forms ({forms.length})</span>
          </button>
          <button type="button" className="btn btn-sm btn-secondary" onClick={loadInitial} disabled={loading}>
            <RefreshCw size={14} />
          </button>
        </div>
      }
    >
      {error && <div className="alert alert-error">{error}</div>}
      {success && <div className="alert alert-success">{success}</div>}

      {tab === 'builder' && (
        <form onSubmit={handleCreateForm}>
          <div className="card" style={{ borderTop: '5px solid var(--brand-blue)', marginBottom: 16 }}>
            <h2 className="card-title">Form Details &amp; Target Audience</h2>
            <div className="form-group">
              <label className="form-label">Form Title *</label>
              <input
                type="text"
                className="form-input"
                placeholder="e.g. Semester Lab Facilities & Teaching Feedback"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                minLength={3}
                maxLength={150}
                required
              />
            </div>

            <div className="form-group">
              <label className="form-label">Form Description / Instructions for Students</label>
              <textarea
                className="form-textarea"
                rows={3}
                placeholder="Explain what this feedback form is about and how students should fill it out..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </div>

            <div className="form-group">
              <label className="form-label">Category *</label>
              <select className="form-select" value={category} onChange={(e) => setCategory(e.target.value)} required>
                {categories.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>

            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label">Send Form To *</label>
              <div className="audience-grid" style={{ marginBottom: 12 }}>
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
                  className={`btn btn-sm ${targetType === 'department_students' ? 'btn-primary' : 'btn-secondary'}`}
                  onClick={() => setTargetType('department_students')}
                >
                  <Building2 size={14} />
                  <span>Particular Department</span>
                </button>
                <button
                  type="button"
                  className={`btn btn-sm ${targetType === 'specific_students' ? 'btn-primary' : 'btn-secondary'}`}
                  onClick={() => setTargetType('specific_students')}
                >
                  <UserCheck size={14} />
                  <span>Particular Student(s)</span>
                </button>
              </div>

              {targetType === 'department_students' && (
                <select
                  className="form-select"
                  value={departmentId}
                  onChange={(e) => setDepartmentId(e.target.value)}
                  required
                >
                  {departments.map((d) => (
                    <option key={d.id} value={d.id}>{d.name} ({d.code})</option>
                  ))}
                </select>
              )}

              {targetType === 'specific_students' && (
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                    <span style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
                      {selectedStudentIds.length} student(s) selected
                    </span>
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
                    placeholder="Search Roll Number or Name..."
                    value={studentSearch}
                    onChange={(e) => setStudentSearch(e.target.value)}
                    style={{ marginBottom: 8 }}
                  />
                  <div style={{ maxHeight: 170, overflowY: 'auto', border: '1px solid var(--border-color)', borderRadius: 6 }}>
                    {filteredStudents.length === 0 ? (
                      <div style={{ padding: 12, color: 'var(--text-muted)' }}>No active students found.</div>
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
                              padding: '7px 12px',
                              borderBottom: '1px solid var(--border-subtle)',
                              cursor: 'pointer',
                              background: checked ? '#f0f7ff' : '#ffffff',
                            }}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() =>
                                setSelectedStudentIds((prev) =>
                                  prev.includes(s.id) ? prev.filter((x) => x !== s.id) : [...prev, s.id]
                                )
                              }
                            />
                            <span style={{ fontSize: 13 }}>
                              <strong>{s.rollNumber}</strong> — {s.fullName}
                            </span>
                          </label>
                        );
                      })
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 14, marginBottom: 16 }}>
            {questions.map((q, idx) => {
              const hasOptions = ['multiple_choice', 'checkboxes', 'dropdown'].includes(q.type);
              return (
                <div key={q.id} className="card" style={{ borderLeft: '4px solid var(--brand-blue)' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                    <strong style={{ fontSize: 13, color: 'var(--brand-blue)' }}>Question {idx + 1}</strong>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <button type="button" className="btn btn-sm btn-secondary" title="Move up" onClick={() => moveQuestion(idx, -1)} disabled={idx === 0}>
                        <ArrowUp size={13} />
                      </button>
                      <button type="button" className="btn btn-sm btn-secondary" title="Move down" onClick={() => moveQuestion(idx, 1)} disabled={idx === questions.length - 1}>
                        <ArrowDown size={13} />
                      </button>
                      <button type="button" className="btn btn-sm btn-secondary" title="Duplicate" onClick={() => duplicateQuestion(idx)}>
                        <Copy size={13} />
                      </button>
                      <button type="button" className="btn btn-sm btn-secondary" title="Delete" onClick={() => removeQuestion(idx)} disabled={questions.length <= 1}>
                        <Trash2 size={13} color="var(--danger)" />
                      </button>
                    </div>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 10, marginBottom: 10 }}>
                    <input
                      type="text"
                      className="form-input"
                      placeholder="Enter your question..."
                      value={q.label}
                      onChange={(e) => updateQuestion(idx, { label: e.target.value })}
                      required
                    />
                    <select
                      className="form-select"
                      value={q.type}
                      onChange={(e) => updateQuestion(idx, { type: e.target.value })}
                    >
                      {QUESTION_TYPE_OPTIONS.map((t) => (
                        <option key={t.value} value={t.value}>{t.label}</option>
                      ))}
                    </select>
                  </div>

                  {hasOptions && (
                    <div style={{ marginBottom: 10, paddingLeft: 10, borderLeft: '2px solid var(--border-subtle)' }}>
                      <div style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 6 }}>Options</div>
                      {q.options.map((opt, optIdx) => (
                        <div key={optIdx} style={{ display: 'flex', gap: 8, marginBottom: 6, alignItems: 'center' }}>
                          <input
                            type="text"
                            className="form-input"
                            value={opt}
                            onChange={(e) => updateOption(idx, optIdx, e.target.value)}
                            placeholder={`Option ${optIdx + 1}`}
                            required
                          />
                          <button
                            type="button"
                            className="btn btn-sm btn-secondary"
                            onClick={() => removeOption(idx, optIdx)}
                            disabled={q.options.length <= 2}
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      ))}
                      <button type="button" className="btn btn-sm btn-secondary" onClick={() => addOption(idx)}>
                        <Plus size={13} />
                        <span>Add Option</span>
                      </button>
                    </div>
                  )}

                  {q.type === 'rating' && (
                    <div style={{ fontSize: 12.5, color: 'var(--text-muted)', marginBottom: 8 }}>
                      Students will pick a 1 to 5 star rating.
                    </div>
                  )}

                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13, cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={q.required}
                      onChange={(e) => updateQuestion(idx, { required: e.target.checked })}
                    />
                    <span>Required</span>
                  </label>
                </div>
              );
            })}
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => setQuestions((prev) => [...prev, makeNewQuestion('short_text')])}
            >
              <Plus size={16} />
              <span>Add Question</span>
            </button>

            <button type="submit" className="btn btn-primary" disabled={submitting || targetCount === 0}>
              <Send size={15} />
              <span>
                {submitting
                  ? 'Sending Form...'
                  : `Send Form to ${targetCount} Student${targetCount === 1 ? '' : 's'}`}
              </span>
            </button>
          </div>
        </form>
      )}

      {tab === 'forms' && (
        <div className="card">
          <h2 className="card-title">Generated Feedback Forms ({forms.length})</h2>
          {loading ? null : forms.length === 0 ? (
            <div className="empty-state-box">No feedback forms created yet. Click <strong>Create Form</strong> to build one.</div>
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Form ID</th>
                    <th>Title &amp; Category</th>
                    <th>Sent To</th>
                    <th>Questions</th>
                    <th>Responses</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {forms.map((f) => (
                    <tr key={f.id}>
                      <td><strong>{f.formCode}</strong></td>
                      <td>
                        <strong>{f.title}</strong>
                        <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                          {f.category} • {formatDateTime(f.createdAt)}
                        </div>
                      </td>
                      <td>{f.targetSummary}</td>
                      <td>{f.questions?.length || 0}</td>
                      <td><strong>{f.responseCount}</strong></td>
                      <td>
                        <span className={`status-badge ${f.isActive ? 'status-Resolved' : 'status-Closed'}`}>
                          {f.isActive ? 'Accepting Responses' : 'Closed'}
                        </span>
                      </td>
                      <td style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                        <button type="button" className="btn btn-sm btn-primary" onClick={() => openResponses(f.id)}>
                          <Eye size={13} />
                          <span>Responses</span>
                        </button>
                        <button type="button" className="btn btn-sm btn-secondary" onClick={() => handleToggleFormStatus(f)}>
                          {f.isActive ? <Lock size={13} /> : <Unlock size={13} />}
                          <span>{f.isActive ? 'Close' : 'Reopen'}</span>
                        </button>
                        <button type="button" className="btn btn-sm btn-danger" onClick={() => handleDeleteForm(f)}>
                          <Trash2 size={13} />
                          <span>Delete</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {tab === 'responses' && activeFormDetail && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div className="card" style={{ borderTop: '4px solid var(--brand-blue)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, flexWrap: 'wrap' }}>
              <div>
                <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--brand-blue)' }}>{activeFormDetail.formCode}</span>
                <h2 style={{ margin: '4px 0 6px' }}>{activeFormDetail.title}</h2>
                {activeFormDetail.description && (
                  <p style={{ margin: 0, color: 'var(--text-secondary)' }}>{activeFormDetail.description}</p>
                )}
                <div style={{ fontSize: 12.5, color: 'var(--text-muted)', marginTop: 6 }}>
                  Target: {activeFormDetail.targetSummary} • {activeResponses.length} Response(s)
                </div>
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button type="button" className="btn btn-sm btn-secondary" onClick={() => setTab('forms')}>
                  Back to All Forms
                </button>
                <button type="button" className="btn btn-sm btn-danger" onClick={() => handleDeleteForm(activeFormDetail)}>
                  <Trash2 size={13} />
                  <span>Delete Form</span>
                </button>
              </div>
            </div>
          </div>

          <div className="card">
            <h3 className="card-title">Response Summary</h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              {activeFormDetail.questions.map((q, idx) => {
                const values = activeResponses.map((r) => r.answers?.[q.id]).filter((v) => v !== undefined && v !== null && v !== '');
                return (
                  <div key={q.id} style={{ padding: 14, border: '1px solid var(--border-subtle)', borderRadius: 8 }}>
                    <div style={{ fontWeight: 600, marginBottom: 8 }}>
                      {idx + 1}. {q.label}
                    </div>
                    {q.type === 'rating' ? (
                      <div style={{ fontSize: 13.5 }}>
                        Average Rating:{' '}
                        <strong>
                          {values.length
                            ? (values.reduce((a, b) => a + Number(b), 0) / values.length).toFixed(2)
                            : '—'}{' '}
                          / 5
                        </strong>{' '}
                        ({values.length} rating(s))
                      </div>
                    ) : ['multiple_choice', 'dropdown', 'checkboxes'].includes(q.type) ? (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                        {q.options.map((opt) => {
                          const cnt = values.filter((v) => (Array.isArray(v) ? v.includes(opt) : v === opt)).length;
                          return (
                            <div key={opt} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
                              <span>{opt}</span>
                              <strong>{cnt}</strong>
                            </div>
                          );
                        })}
                      </div>
                    ) : values.length === 0 ? (
                      <div style={{ color: 'var(--text-muted)', fontSize: 13 }}>No text responses yet.</div>
                    ) : (
                      <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13 }}>
                        {values.map((v, vi) => (
                          <li key={vi}>{String(v)}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          <div className="card">
            <h3 className="card-title">Individual Student Responses ({activeResponses.length})</h3>
            {activeResponses.length === 0 ? (
              <div className="empty-state-box">No students have submitted this form yet.</div>
            ) : (
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Student</th>
                      <th>Submitted At</th>
                      {activeFormDetail.questions.map((q) => (
                        <th key={q.id}>{q.label}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {activeResponses.map((r) => (
                      <tr key={r.id}>
                        <td>
                          <div>
                            <strong>{r.submittedBy?.rollNumber || 'Unknown'}</strong>
                            <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{r.submittedBy?.fullName || ''}</div>
                          </div>
                        </td>
                        <td style={{ whiteSpace: 'nowrap', color: 'var(--text-secondary)' }}>{formatDateTime(r.createdAt)}</td>
                        {activeFormDetail.questions.map((q) => {
                          const v = r.answers?.[q.id];
                          return (
                            <td key={q.id}>
                              {Array.isArray(v) ? v.join(', ') || '—' : v !== undefined && v !== null && v !== '' ? String(v) : '—'}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </AppShell>
  );
}
