import React, { useState } from 'react';
import { AppShell } from '../components/AppShell';
import { PasswordInput } from '../components/PasswordInput';
import { useAuth } from '../context/AuthContext';
import { api } from '../api/client';
import { formatDateTime } from '../components/StatusBadge';

export function ProfilePage() {
  const { user, accountType, logout } = useAuth();
  const [form, setForm] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  async function handlePasswordChange(e) {
    e.preventDefault();
    setError('');
    setSuccess('');
    if (form.newPassword !== form.confirmPassword) {
      setError('New passwords do not match.');
      return;
    }
    setSaving(true);
    try {
      const res = await api.changePassword({
        currentPassword: form.currentPassword,
        newPassword: form.newPassword,
      });
      setSuccess(res.message);
      setForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <AppShell title="Profile & Security" breadcrumb="Dashboard / Profile & Security">
      <div className="two-col">
        <div className="card">
          <h2 className="card-title">Account Information</h2>
          <div className="table-wrap">
          <table className="data-table">
            <tbody>
              <tr>
                <th>{accountType === 'admin' ? 'Admin Username' : 'Roll Number'}</th>
                <td><strong>{accountType === 'admin' ? user?.username : user?.rollNumber}</strong></td>
              </tr>
              <tr>
                <th>Full Name</th>
                <td>{user?.fullName}</td>
              </tr>
              <tr>
                <th>Email</th>
                <td>{user?.email}</td>
              </tr>
              {accountType === 'student' ? (
                <>
                  <tr>
                    <th>Department</th>
                    <td>{user?.departmentName} ({user?.departmentCode})</td>
                  </tr>
                  <tr>
                    <th>Batch Year</th>
                    <td>{user?.batchYear}</td>
                  </tr>
                </>
              ) : (
                <>
                  <tr>
                    <th>Role</th>
                    <td>{user?.role}</td>
                  </tr>
                  <tr>
                    <th>Designation</th>
                    <td>{user?.designation}</td>
                  </tr>
                </>
              )}
              <tr>
                <th>Last Login</th>
                <td>{formatDateTime(user?.lastLoginAt)}</td>
              </tr>
            </tbody>
          </table>
          </div>

          <div style={{ marginTop: 16 }}>
            <button type="button" className="btn btn-secondary btn-sm" onClick={async () => { await api.logoutAll(); await logout(); }}>
              Sign Out From All Devices
            </button>
          </div>
        </div>

        <div className="card">
          <h2 className="card-title">Change Password</h2>
          {error && <div className="alert alert-error">{error}</div>}
          {success && <div className="alert alert-success">{success}</div>}
          <form onSubmit={handlePasswordChange}>
            <div className="form-group">
              <label className="form-label">Current Password</label>
              <PasswordInput
                value={form.currentPassword}
                onChange={(e) => setForm({ ...form, currentPassword: e.target.value })}
                required
              />
            </div>
            <div className="form-group">
              <label className="form-label">New Password (min 8 characters)</label>
              <PasswordInput
                value={form.newPassword}
                onChange={(e) => setForm({ ...form, newPassword: e.target.value })}
                minLength={8}
                required
              />
            </div>
            <div className="form-group">
              <label className="form-label">Confirm New Password</label>
              <PasswordInput
                value={form.confirmPassword}
                onChange={(e) => setForm({ ...form, confirmPassword: e.target.value })}
                minLength={8}
                required
              />
            </div>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Updating...' : 'Update Password'}
            </button>
          </form>
        </div>
      </div>
    </AppShell>
  );
}
