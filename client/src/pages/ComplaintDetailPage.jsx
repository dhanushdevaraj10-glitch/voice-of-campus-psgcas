import React, { useEffect, useState, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { ArrowLeft, Paperclip, RotateCcw, Send, Lock } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { StatusBadge, formatDateTime } from '../components/StatusBadge';
import { useAuth } from '../context/AuthContext';
import { api } from '../api/client';

export function ComplaintDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { accountType } = useAuth();

  const [complaint, setComplaint] = useState(null);
  const [departments, setDepartments] = useState([]);
  const [statuses, setStatuses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionMsg, setActionMsg] = useState('');

  // Reply box
  const [replyText, setReplyText] = useState('');
  const [isInternalNote, setIsInternalNote] = useState(false);
  const [postingReply, setPostingReply] = useState(false);

  // Student reopen
  const [reopenReason, setReopenReason] = useState('');
  const [showReopenBox, setShowReopenBox] = useState(false);

  // Admin management form
  const [adminStatus, setAdminStatus] = useState('');
  const [adminDeptId, setAdminDeptId] = useState('');
  const [statusNote, setStatusNote] = useState('');
  const [resolutionDetails, setResolutionDetails] = useState('');
  const [rejectionReason, setRejectionReason] = useState('');
  const [savingAdmin, setSavingAdmin] = useState(false);

  const loadDetail = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [detailRes, metaRes, deptRes] = await Promise.all([
        api.getComplaintDetail(id),
        api.getMeta(),
        api.getDepartments(),
      ]);
      const c = detailRes.complaint;
      setComplaint(c);
      setStatuses(metaRes.complaintStatuses || []);
      setDepartments(deptRes.departments || []);
      setAdminStatus(c.status);
      setAdminDeptId(c.assignedDepartmentId || c.departmentId);
      setResolutionDetails(c.resolutionDetails || '');
      setRejectionReason(c.rejectionReason || '');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadDetail();
  }, [loadDetail]);

  async function handlePostReply(e) {
    e.preventDefault();
    if (!replyText.trim()) return;
    setPostingReply(true);
    setError('');
    setActionMsg('');
    try {
      await api.addComplaintResponse(id, { message: replyText, isInternalNote });
      setReplyText('');
      setIsInternalNote(false);
      setActionMsg('Response saved to complaint record.');
      await loadDetail();
    } catch (err) {
      setError(err.message);
    } finally {
      setPostingReply(false);
    }
  }

  async function handleReopen(e) {
    e.preventDefault();
    setError('');
    setActionMsg('');
    try {
      await api.reopenComplaint(id, reopenReason);
      setShowReopenBox(false);
      setReopenReason('');
      setActionMsg('Complaint reopened and administrators notified.');
      await loadDetail();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleAssignDepartment() {
    setSavingAdmin(true);
    setError('');
    setActionMsg('');
    try {
      const res = await api.assignComplaint(id, { departmentId: adminDeptId, note: statusNote });
      setComplaint(res.complaint);
      setStatusNote('');
      setActionMsg(res.message);
    } catch (err) {
      setError(err.message);
    } finally {
      setSavingAdmin(false);
    }
  }

  async function handleUpdateStatus(e) {
    e.preventDefault();
    setSavingAdmin(true);
    setError('');
    setActionMsg('');
    try {
      const res = await api.updateComplaintStatus(id, {
        status: adminStatus,
        note: statusNote,
        assignedDepartmentId: adminDeptId,
        resolutionDetails,
        rejectionReason,
      });
      setComplaint(res.complaint);
      setStatusNote('');
      setActionMsg(res.message);
    } catch (err) {
      setError(err.message);
    } finally {
      setSavingAdmin(false);
    }
  }

  return (
    <AppShell
      title={complaint ? `Complaint ${complaint.complaintCode}` : 'Complaint Details'}
      breadcrumb={accountType === 'admin' ? 'Admin Console / Complaints / Detail' : 'Dashboard / My Complaints / Detail'}
      action={
        <button
          type="button"
          className="btn btn-secondary"
          onClick={() => navigate(accountType === 'admin' ? '/admin/complaints' : '/my-complaints')}
        >
          <ArrowLeft size={16} />
          <span>Back to List</span>
        </button>
      }
    >
      {error && <div className="alert alert-error">{error}</div>}
      {actionMsg && <div className="alert alert-success">{actionMsg}</div>}

      {loading ? null : !complaint ? (
        <div className="card">Complaint could not be loaded.</div>
      ) : (
        <div className="two-col">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            <div className="card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, flexWrap: 'wrap' }}>
                <div>
                  <span style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--brand-blue)' }}>
                    {complaint.complaintCode}
                  </span>
                  <h2 style={{ margin: '4px 0 8px', fontSize: 20 }}>{complaint.title}</h2>
                </div>
                <StatusBadge status={complaint.status} />
              </div>

              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
                  gap: 10,
                  padding: '12px 14px',
                  background: 'var(--bg-muted)',
                  borderRadius: 6,
                  marginBottom: 14,
                  fontSize: 13,
                }}
              >
                <div>
                  <div style={{ color: 'var(--text-muted)', fontSize: 11.5 }}>Submitted By</div>
                  <strong>
                    {complaint.submittedBy?.isAnonymous
                      ? 'Anonymous Student'
                      : `${complaint.submittedBy?.rollNumber} (${complaint.submittedBy?.fullName})`}
                  </strong>
                </div>
                <div>
                  <div style={{ color: 'var(--text-muted)', fontSize: 11.5 }}>Category</div>
                  <strong>{complaint.category}</strong>
                </div>
                <div>
                  <div style={{ color: 'var(--text-muted)', fontSize: 11.5 }}>Origin Department</div>
                  <strong>{complaint.departmentName}</strong>
                </div>
                <div>
                  <div style={{ color: 'var(--text-muted)', fontSize: 11.5 }}>Assigned To</div>
                  <strong>{complaint.assignedDepartmentName || 'Pending Assignment'}</strong>
                </div>
                <div>
                  <div style={{ color: 'var(--text-muted)', fontSize: 11.5 }}>Location</div>
                  <strong>{complaint.location}</strong>
                </div>
                <div>
                  <div style={{ color: 'var(--text-muted)', fontSize: 11.5 }}>Submitted On</div>
                  <strong>{formatDateTime(complaint.createdAt)}</strong>
                </div>
              </div>

              <div style={{ whiteSpace: 'pre-wrap', lineHeight: 1.6 }}>{complaint.description}</div>

              {complaint.attachment && (
                <div style={{ marginTop: 14, paddingTop: 12, borderTop: '1px solid var(--border-subtle)' }}>
                  <a
                    href={complaint.attachment.url}
                    target="_blank"
                    rel="noreferrer"
                    className="btn btn-sm btn-secondary"
                  >
                    <Paperclip size={14} />
                    <span>
                      View Attachment: {complaint.attachment.originalName} (
                      {Math.max(1, Math.round(complaint.attachment.size / 1024))} KB)
                    </span>
                  </a>
                </div>
              )}

              {complaint.resolutionDetails && (
                <div className="alert alert-success" style={{ marginTop: 14, marginBottom: 0 }}>
                  <strong>Resolution Details:</strong> {complaint.resolutionDetails}
                </div>
              )}

              {complaint.rejectionReason && (
                <div className="alert alert-error" style={{ marginTop: 14, marginBottom: 0 }}>
                  <strong>Rejection Reason:</strong> {complaint.rejectionReason}
                </div>
              )}

              {accountType === 'student' && ['Resolved', 'Closed'].includes(complaint.status) && (
                <div style={{ marginTop: 16 }}>
                  {!showReopenBox ? (
                    <button type="button" className="btn btn-secondary btn-sm" onClick={() => setShowReopenBox(true)}>
                      <RotateCcw size={14} />
                      <span>Issue Not Resolved? Reopen Complaint</span>
                    </button>
                  ) : (
                    <form onSubmit={handleReopen} style={{ padding: 12, background: 'var(--bg-muted)', borderRadius: 6 }}>
                      <label className="form-label">Reason for Reopening *</label>
                      <textarea
                        className="form-textarea"
                        rows={3}
                        value={reopenReason}
                        onChange={(e) => setReopenReason(e.target.value)}
                        placeholder="Explain why the resolution was insufficient..."
                        minLength={5}
                        required
                      />
                      <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
                        <button type="submit" className="btn btn-primary btn-sm">Confirm Reopen</button>
                        <button type="button" className="btn btn-secondary btn-sm" onClick={() => setShowReopenBox(false)}>
                          Cancel
                        </button>
                      </div>
                    </form>
                  )}
                </div>
              )}
            </div>

            <div className="card">
              <h3 className="card-title">Responses &amp; Follow-up</h3>
              {(complaint.responses || []).length === 0 ? (
                <p style={{ color: 'var(--text-muted)' }}>No responses posted yet.</p>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 16 }}>
                  {complaint.responses.map((r) => (
                    <div
                      key={r.id}
                      style={{
                        padding: '10px 14px',
                        borderRadius: 6,
                        border: '1px solid var(--border-subtle)',
                        background: r.isInternalNote ? '#fffbeb' : r.authorRole === 'admin' ? '#f0f7ff' : '#f8f9fb',
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, marginBottom: 4 }}>
                        <strong>
                          {r.authorName}
                          {r.isInternalNote && (
                            <span style={{ marginLeft: 8, color: '#92400e', display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                              <Lock size={11} /> Internal Admin Note
                            </span>
                          )}
                        </strong>
                        <span style={{ color: 'var(--text-muted)' }}>{formatDateTime(r.createdAt)}</span>
                      </div>
                      <div style={{ whiteSpace: 'pre-wrap' }}>{r.message}</div>
                    </div>
                  ))}
                </div>
              )}

              <form onSubmit={handlePostReply}>
                <div className="form-group">
                  <label className="form-label">
                    {accountType === 'admin' ? 'Add Official Response / Internal Note' : 'Add Follow-up Message'}
                  </label>
                  <textarea
                    className="form-textarea"
                    rows={3}
                    placeholder="Write your message..."
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    required
                  />
                </div>
                {accountType === 'admin' && (
                  <label style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10, fontSize: 13 }}>
                    <input
                      type="checkbox"
                      checked={isInternalNote}
                      onChange={(e) => setIsInternalNote(e.target.checked)}
                    />
                    <span>Save as internal admin note (hidden from student)</span>
                  </label>
                )}
                <button type="submit" className="btn btn-primary btn-sm" disabled={postingReply}>
                  <Send size={14} />
                  <span>{postingReply ? 'Posting...' : 'Post Message'}</span>
                </button>
              </form>
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            {accountType === 'admin' && (
              <div className="card">
                <h3 className="card-title">Administrator Actions</h3>
                <form onSubmit={handleUpdateStatus}>
                  <div className="form-group">
                    <label className="form-label">Assign Department</label>
                    <div style={{ display: 'flex', gap: 8 }}>
                      <select
                        className="form-select"
                        value={adminDeptId}
                        onChange={(e) => setAdminDeptId(e.target.value)}
                      >
                        {departments.map((d) => (
                          <option key={d.id} value={d.id}>
                            {d.name} ({d.code})
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        disabled={savingAdmin}
                        onClick={handleAssignDepartment}
                      >
                        Assign
                      </button>
                    </div>
                  </div>

                  <div className="form-group">
                    <label className="form-label">Complaint Status</label>
                    <select
                      className="form-select"
                      value={adminStatus}
                      onChange={(e) => setAdminStatus(e.target.value)}
                    >
                      {statuses.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  </div>

                  {adminStatus === 'Resolved' && (
                    <div className="form-group">
                      <label className="form-label">Resolution Details *</label>
                      <textarea
                        className="form-textarea"
                        rows={3}
                        placeholder="Describe action taken to resolve this complaint..."
                        value={resolutionDetails}
                        onChange={(e) => setResolutionDetails(e.target.value)}
                        required
                      />
                    </div>
                  )}

                  {adminStatus === 'Rejected' && (
                    <div className="form-group">
                      <label className="form-label">Rejection Reason *</label>
                      <textarea
                        className="form-textarea"
                        rows={3}
                        placeholder="State clearly why this complaint is being rejected..."
                        value={rejectionReason}
                        onChange={(e) => setRejectionReason(e.target.value)}
                        required
                      />
                    </div>
                  )}

                  <div className="form-group">
                    <label className="form-label">Action Note (logged in status history)</label>
                    <input
                      type="text"
                      className="form-input"
                      placeholder="Optional remark for status audit log..."
                      value={statusNote}
                      onChange={(e) => setStatusNote(e.target.value)}
                    />
                  </div>

                  <button type="submit" className="btn btn-primary" disabled={savingAdmin} style={{ width: '100%' }}>
                    {savingAdmin ? 'Saving Update...' : 'Update Status & Notify Student'}
                  </button>
                </form>
              </div>
            )}

            <div className="card">
              <h3 className="card-title">Status History</h3>
              <div className="timeline">
                {(complaint.history || []).map((h) => (
                  <div key={h.id} className="timeline-item">
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <StatusBadge status={h.toStatus} />
                      {h.fromStatus && (
                        <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>from {h.fromStatus}</span>
                      )}
                    </div>
                    {h.note && <div style={{ fontSize: 13, marginTop: 4 }}>{h.note}</div>}
                    <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 3 }}>
                      {h.changedByName} • {formatDateTime(h.createdAt)}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
