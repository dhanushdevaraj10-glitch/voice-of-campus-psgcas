import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ShieldCheck, Upload } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { api } from '../api/client';

export function SubmitComplaintPage() {
  const navigate = useNavigate();

  const [departments, setDepartments] = useState([]);
  const [categories, setCategories] = useState([]);
  const [form, setForm] = useState({
    title: '',
    category: '',
    departmentId: '',
    location: '',
    description: '',
    isAnonymous: true,
  });
  const [file, setFile] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    Promise.all([api.getDepartments(), api.getMeta()])
      .then(([dRes, mRes]) => {
        const depts = dRes.departments || [];
        const cats = mRes.complaintCategories || [];
        setDepartments(depts);
        setCategories(cats);
        setForm((prev) => ({
          ...prev,
          category: prev.category || cats[0] || '',
          departmentId: prev.departmentId || depts[0]?.id || '',
        }));
      })
      .catch((err) => setError(err.message));
  }, []);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const fd = new FormData();
      fd.append('title', form.title);
      fd.append('category', form.category);
      fd.append('departmentId', form.departmentId);
      fd.append('location', form.location);
      fd.append('description', form.description);
      fd.append('isAnonymous', 'true');
      if (file) {
        fd.append('attachment', file);
      }

      const res = await api.submitComplaint(fd);
      navigate(`/complaints/${res.complaint.id}`);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AppShell title="Submit Complaint" breadcrumb="Dashboard / Submit Complaint">
      <div className="card">
        <h2 className="card-title">Lodge a Campus Complaint</h2>
        {error && <div className="alert alert-error">{error}</div>}

        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label className="form-label">Complaint Title *</label>
            <input
              type="text"
              className="form-input"
              placeholder="Brief, clear summary of the issue (min 5 characters)"
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              minLength={5}
              maxLength={150}
              required
            />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 14 }}>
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
              <label className="form-label">Concerned Department *</label>
              <select
                className="form-select"
                value={form.departmentId}
                onChange={(e) => setForm({ ...form, departmentId: e.target.value })}
                required
              >
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name} ({d.code})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="form-group">
            <label className="form-label">Location on Campus *</label>
            <input
              type="text"
              className="form-input"
              placeholder="e.g. A-Block Room 204, Central Library 2nd Floor, Men's Hostel Block B"
              value={form.location}
              onChange={(e) => setForm({ ...form, location: e.target.value })}
              minLength={2}
              maxLength={150}
              required
            />
          </div>

          <div className="form-group">
            <label className="form-label">Detailed Description *</label>
            <textarea
              className="form-textarea"
              placeholder="Describe what happened, when it occurred, and what resolution is requested (min 15 characters)..."
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              minLength={15}
              maxLength={5000}
              rows={5}
              required
            />
          </div>

          <div className="form-group">
            <label className="form-label">Supporting Attachment (Optional — JPG, PNG, WebP, or PDF, max 5 MB)</label>
            <label
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 8,
                padding: '8px 14px',
                border: '1px dashed #adb5bd',
                borderRadius: 6,
                cursor: 'pointer',
                background: 'var(--bg-muted)',
              }}
            >
              <Upload size={16} />
              <span>{file ? `${file.name} (${Math.round(file.size / 1024)} KB)` : 'Choose file to attach'}</span>
              <input
                type="file"
                accept=".jpg,.jpeg,.png,.webp,.pdf"
                style={{ display: 'none' }}
                onChange={(e) => setFile(e.target.files?.[0] || null)}
              />
            </label>
            {file && (
              <button
                type="button"
                className="btn btn-sm btn-secondary"
                style={{ marginLeft: 10 }}
                onClick={() => setFile(null)}
              >
                Remove
              </button>
            )}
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
                  Your name, roll number, email, and personal details are never visible to Super Admin, Admin, or Department Admin. You can still track status updates and read replies in My Complaints.
                </div>
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', gap: 10 }}>
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              {submitting ? 'Submitting to Database...' : 'Submit Complaint'}
            </button>
            <button type="button" className="btn btn-secondary" onClick={() => navigate('/')}>
              Cancel
            </button>
          </div>
        </form>
      </div>
    </AppShell>
  );
}
