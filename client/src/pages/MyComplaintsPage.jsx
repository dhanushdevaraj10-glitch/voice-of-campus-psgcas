import React, { useEffect, useState, useCallback } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { FilePlus2, Search } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { StatusBadge, formatDateTime } from '../components/StatusBadge';
import { api } from '../api/client';

export function MyComplaintsPage() {
  const navigate = useNavigate();
  const [complaints, setComplaints] = useState([]);
  const [meta, setMeta] = useState({ complaintStatuses: [], complaintCategories: [] });
  const [filters, setFilters] = useState({ search: '', status: '', category: '' });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    api.getMeta().then(setMeta).catch(() => {});
  }, []);

  const fetchComplaints = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.getMyComplaints(filters);
      setComplaints(res.complaints || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    fetchComplaints();
  }, [fetchComplaints]);

  return (
    <AppShell
      title="My Complaints"
      breadcrumb="Dashboard / My Complaints"
      action={
        <button type="button" className="btn btn-primary" onClick={() => navigate('/submit-complaint')}>
          <FilePlus2 size={16} />
          <span>New Complaint</span>
        </button>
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
              placeholder="Search by Complaint ID, title, or location..."
              value={filters.search}
              onChange={(e) => setFilters({ ...filters, search: e.target.value })}
            />
          </div>
          <select
            className="form-select"
            value={filters.status}
            onChange={(e) => setFilters({ ...filters, status: e.target.value })}
          >
            <option value="">All Statuses</option>
            {meta.complaintStatuses.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
          <select
            className="form-select"
            value={filters.category}
            onChange={(e) => setFilters({ ...filters, category: e.target.value })}
          >
            <option value="">All Categories</option>
            {meta.complaintCategories.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        </div>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      <div className="card">
        {loading ? null : complaints.length === 0 ? (
          <p style={{ color: 'var(--text-muted)' }}>No complaints match your filter.</p>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Complaint ID</th>
                  <th>Title &amp; Location</th>
                  <th>Category</th>
                  <th>Department</th>
                  <th>Status</th>
                  <th>Submitted On</th>
                </tr>
              </thead>
              <tbody>
                {complaints.map((c) => (
                  <tr key={c.id}>
                    <td>
                      <Link to={`/complaints/${c.id}`} style={{ fontWeight: 700 }}>
                        {c.complaintCode}
                      </Link>
                    </td>
                    <td>
                      <Link to={`/complaints/${c.id}`} style={{ fontWeight: 600, color: 'var(--text-primary)' }}>
                        {c.title}
                      </Link>
                      <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                        {c.location} {c.isAnonymous ? '• Submitted Anonymously' : ''}
                      </div>
                    </td>
                    <td>{c.category}</td>
                    <td>{c.assignedDepartmentName || c.departmentName}</td>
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
    </AppShell>
  );
}
