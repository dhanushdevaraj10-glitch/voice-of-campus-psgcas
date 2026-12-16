import React, { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { Search, RefreshCw } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { StatusBadge, formatDateTime } from '../components/StatusBadge';
import { api } from '../api/client';

export function AdminComplaintsPage() {
  const [complaints, setComplaints] = useState([]);
  const [meta, setMeta] = useState({ complaintStatuses: [], complaintCategories: [] });
  const [departments, setDepartments] = useState([]);
  const [filters, setFilters] = useState({
    search: '',
    status: '',
    category: '',
    departmentId: '',
    anonymous: '',
    fromDate: '',
    toDate: '',
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    Promise.all([api.getMeta(), api.getAdminDepartments()])
      .then(([mRes, dRes]) => {
        setMeta(mRes);
        setDepartments(dRes.departments || []);
      })
      .catch(() => {});
  }, []);

  const loadComplaints = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const payload = { ...filters };
      if (payload.toDate) {
        payload.toDate = `${payload.toDate}T23:59:59.999Z`;
      }
      const res = await api.getAdminComplaints(payload);
      setComplaints(res.complaints || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    loadComplaints();
  }, [loadComplaints]);

  return (
    <AppShell
      title="Complaints Queue"
      breadcrumb="Admin Console / Complaints"
      action={
        <button type="button" className="btn btn-secondary" onClick={loadComplaints} disabled={loading}>
          <RefreshCw size={15} />
          <span>Refresh</span>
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
              placeholder="Search ID, title, description, location..."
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

          <select
            className="form-select"
            value={filters.departmentId}
            onChange={(e) => setFilters({ ...filters, departmentId: e.target.value })}
          >
            <option value="">All Departments</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>{d.code} - {d.name}</option>
            ))}
          </select>

          <select
            className="form-select"
            value={filters.anonymous}
            onChange={(e) => setFilters({ ...filters, anonymous: e.target.value })}
          >
            <option value="">All Privacy Types</option>
            <option value="true">Anonymous Only</option>
            <option value="false">Identified Only</option>
          </select>

          <input
            type="date"
            className="form-input"
            title="From Date"
            value={filters.fromDate}
            onChange={(e) => setFilters({ ...filters, fromDate: e.target.value })}
          />
          <input
            type="date"
            className="form-input"
            title="To Date"
            value={filters.toDate}
            onChange={(e) => setFilters({ ...filters, toDate: e.target.value })}
          />
        </div>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      <div className="card">
        {loading ? null : complaints.length === 0 ? (
          <p style={{ color: 'var(--text-muted)' }}>No complaints found matching your criteria.</p>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Complaint ID</th>
                  <th>Title &amp; Location</th>
                  <th>Submitted By</th>
                  <th>Category</th>
                  <th>Department</th>
                  <th>Status</th>
                  <th>Date</th>
                  <th>Action</th>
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
                      <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{c.location}</div>
                    </td>
                    <td>
                      {c.submittedBy?.isAnonymous ? (
                        <span style={{ color: 'var(--text-muted)', fontStyle: 'italic' }}>Anonymous Student</span>
                      ) : (
                        <div>
                          <strong>{c.submittedBy?.rollNumber}</strong>
                          <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{c.submittedBy?.fullName}</div>
                        </div>
                      )}
                    </td>
                    <td>{c.category}</td>
                    <td>
                      <div>{c.assignedDepartmentName || c.departmentName}</div>
                      {c.assignedDepartmentName && c.assignedDepartmentName !== c.departmentName && (
                        <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>From: {c.departmentName}</div>
                      )}
                    </td>
                    <td><StatusBadge status={c.status} /></td>
                    <td style={{ whiteSpace: 'nowrap', color: 'var(--text-secondary)' }}>
                      {formatDateTime(c.createdAt)}
                    </td>
                    <td>
                      <Link to={`/complaints/${c.id}`} className="btn btn-sm btn-primary">
                        Review
                      </Link>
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
