import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { PasswordInput } from '../components/PasswordInput';

export function LoginPage({ defaultPortal = 'student' }) {
  const navigate = useNavigate();
  const { setAuthenticated } = useAuth();

  const [mode, setMode] = useState('login'); // 'login' | 'register' | 'setup-admin' | 'forgot'
  const [portal, setPortal] = useState(defaultPortal); // 'student' | 'admin'
  const [setupStatus, setSetupStatus] = useState({ needsInitialAdmin: false, requiresSetupKey: false, emailConfigured: false });
  const [departments, setDepartments] = useState([]);
  const [showHelp, setShowHelp] = useState(false);

  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Login form
  const [username, setUsername] = useState(defaultPortal === 'admin' ? 'PSGCAS' : '');
  const [loginEmail, setLoginEmail] = useState('');
  const [requiresEmail, setRequiresEmail] = useState(false);
  const [password, setPassword] = useState('');

  // Student registration form
  const [regForm, setRegForm] = useState({
    rollNumber: '',
    fullName: '',
    email: '',
    phone: '',
    departmentId: '',
    batchYear: String(new Date().getFullYear()),
    password: '',
    confirmPassword: '',
  });

  // Initial admin setup form (available only on /admin/login when 0 admins exist)
  const [adminForm, setAdminForm] = useState({
    username: 'PSGCAS',
    fullName: '',
    email: '',
    designation: 'Chief Administrator',
    password: '',
    confirmPassword: '',
    setupKey: '',
  });

  // Authorized admin registration form (available only on /admin/login)
  const [adminRegForm, setAdminRegForm] = useState({
    authorizingUsername: 'PSGCAS',
    authorizingPassword: '',
    username: 'PSGCAS',
    fullName: '',
    email: '',
    designation: 'Administrator',
    role: 'admin',
    password: '',
    confirmPassword: '',
  });

  // Forgot password
  const [forgotIdentifier, setForgotIdentifier] = useState('');

  useEffect(() => {
    setPortal(defaultPortal);
    setMode('login');
    setUsername(defaultPortal === 'admin' ? 'PSGCAS' : '');
    setLoginEmail('');
    setRequiresEmail(false);
    setPassword('');
    setError('');
    setSuccess('');
  }, [defaultPortal]);

  useEffect(() => {
    Promise.all([api.getSetupStatus(), api.getDepartments()])
      .then(([status, deptRes]) => {
        setSetupStatus(status);
        setDepartments(deptRes.departments || []);
        if (deptRes.departments?.length) {
          setRegForm((f) => ({ ...f, departmentId: f.departmentId || deptRes.departments[0].id }));
        }
      })
      .catch(() => {});
  }, []);

  function switchMode(nextMode) {
    setMode(nextMode);
    setError('');
    setSuccess('');
  }

  async function handleLogin(e) {
    e.preventDefault();
    setError('');
    setSuccess('');
    setSubmitting(true);
    try {
      const data = await api.login({
        username: portal === 'admin' ? 'PSGCAS' : username,
        email: portal === 'admin' && loginEmail ? loginEmail : undefined,
        password,
        accountType: portal,
      });
      setAuthenticated(data);
      navigate(data.accountType === 'admin' ? '/admin' : '/');
    } catch (err) {
      if (err.data?.requiresEmail) {
        setRequiresEmail(true);
      }
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRegisterStudent(e) {
    e.preventDefault();
    setError('');
    setSuccess('');
    if (regForm.password !== regForm.confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setSubmitting(true);
    try {
      const data = await api.registerStudent({
        rollNumber: regForm.rollNumber,
        fullName: regForm.fullName,
        email: regForm.email,
        phone: regForm.phone,
        departmentId: regForm.departmentId,
        batchYear: regForm.batchYear,
        password: regForm.password,
      });
      setAuthenticated(data);
      navigate('/');
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSetupAdmin(e) {
    e.preventDefault();
    setError('');
    setSuccess('');
    if (adminForm.password !== adminForm.confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setSubmitting(true);
    try {
      const data = await api.setupInitialAdmin({
        username: adminForm.username,
        fullName: adminForm.fullName,
        email: adminForm.email,
        designation: adminForm.designation,
        password: adminForm.password,
        setupKey: adminForm.setupKey || undefined,
      });
      setAuthenticated(data);
      navigate('/admin');
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRegisterAdmin(e) {
    e.preventDefault();
    setError('');
    setSuccess('');
    if (adminRegForm.password !== adminRegForm.confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setSubmitting(true);
    try {
      const data = await api.registerAdmin({
        authorizingUsername: adminRegForm.authorizingUsername,
        authorizingPassword: adminRegForm.authorizingPassword,
        username: 'PSGCAS',
        fullName: adminRegForm.fullName,
        email: adminRegForm.email,
        designation: adminRegForm.designation,
        role: adminRegForm.role,
        password: adminRegForm.password,
      });
      setAuthenticated(data);
      navigate('/admin');
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleForgot(e) {
    e.preventDefault();
    setError('');
    setSuccess('');
    setSubmitting(true);
    try {
      const res = await api.forgotPassword(forgotIdentifier);
      setSuccess(res.message);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="login-canvas">
      <div className="login-card">
        <div className="login-logo-wrap">
          <img src="/psg-cas-logo.png" alt="PSG College of Arts & Science" className="login-logo-img" />
          <div className="login-brand-subtitle">
            {portal === 'admin'
              ? 'Voice of Campus – Administrator Portal'
              : 'Voice of Campus'}
          </div>
        </div>

        {portal === 'admin' && setupStatus.needsInitialAdmin && mode !== 'setup-admin' && (
          <div className="alert alert-info" style={{ fontSize: 12.5 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700, marginBottom: 4 }}>
              <ShieldAlert size={15} />
              First-Time System Setup Required
            </div>
            No administrator account exists yet.{' '}
            <button
              type="button"
              onClick={() => switchMode('setup-admin')}
              style={{
                background: 'none',
                border: 'none',
                padding: 0,
                color: 'var(--brand-blue)',
                fontWeight: 700,
                cursor: 'pointer',
                textDecoration: 'underline',
              }}
            >
              Initialize Chief Admin Account (PSGCAS)
            </button>
          </div>
        )}

        {error && <div className="alert alert-error">{error}</div>}
        {success && <div className="alert alert-success">{success}</div>}

        {mode === 'login' && (
          <form onSubmit={handleLogin}>
            <div className="form-group">
              <input
                type="text"
                className="form-input"
                placeholder={portal === 'admin' ? 'PSGCAS' : 'Username (e.g. 24BCC501)'}
                value={portal === 'admin' ? 'PSGCAS' : username}
                onChange={(e) => {
                  if (portal !== 'admin') setUsername(e.target.value);
                }}
                readOnly={portal === 'admin'}
                style={portal === 'admin' ? { background: '#f8f9fb', fontWeight: 600 } : undefined}
                autoComplete="username"
                required
              />
            </div>

            {portal === 'admin' && requiresEmail && (
              <div className="form-group">
                <input
                  type="email"
                  className="form-input"
                  placeholder="Official Email (required to select your PSGCAS account)"
                  value={loginEmail}
                  onChange={(e) => setLoginEmail(e.target.value)}
                  autoComplete="email"
                  required
                />
              </div>
            )}

            <div className="form-group">
              <PasswordInput
                placeholder="Password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
                required
              />
            </div>

            <button type="submit" className="btn btn-primary" disabled={submitting} style={{ padding: '8px 20px' }}>
              {submitting ? 'Logging in...' : portal === 'admin' ? 'Admin Log in' : 'Log in'}
            </button>

            <div style={{ marginTop: 12 }}>
              <button
                type="button"
                onClick={() => switchMode('forgot')}
                style={{ background: 'none', border: 'none', padding: 0, color: 'var(--brand-blue)', cursor: 'pointer', fontSize: 13.5 }}
              >
                Lost password?
              </button>
            </div>

            {portal === 'student' ? (
              <>
                <hr style={{ border: 0, borderTop: '1px solid var(--border-subtle)', margin: '20px 0 16px' }} />
                <div style={{ fontSize: 14, color: 'var(--text-primary)', marginBottom: 8 }}>
                  Student at PSG CAS?
                </div>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => switchMode('register')}
                >
                  Register with Roll Number
                </button>
              </>
            ) : (
              <>
                <hr style={{ border: 0, borderTop: '1px solid var(--border-subtle)', margin: '20px 0 16px' }} />
                <div style={{ fontSize: 14, color: 'var(--text-primary)', marginBottom: 8 }}>
                  Admin at PSG CAS?
                </div>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => switchMode(setupStatus.needsInitialAdmin ? 'setup-admin' : 'register-admin')}
                >
                  Register Admin Account
                </button>
              </>
            )}
          </form>
        )}

        {mode === 'register' && (
          <form onSubmit={handleRegisterStudent}>
            <h2 style={{ margin: '0 0 12px', fontSize: 17 }}>Student Account Registration</h2>
            <div className="form-group">
              <label className="form-label">College Roll Number</label>
              <input
                type="text"
                className="form-input"
                placeholder="e.g. 24BCC501"
                value={regForm.rollNumber}
                onChange={(e) => setRegForm({ ...regForm, rollNumber: e.target.value.toUpperCase() })}
                required
              />
            </div>
            <div className="form-group">
              <label className="form-label">Full Name</label>
              <input
                type="text"
                className="form-input"
                placeholder="Your full name"
                value={regForm.fullName}
                onChange={(e) => setRegForm({ ...regForm, fullName: e.target.value })}
                required
              />
            </div>
            <div className="form-group">
              <label className="form-label">College / Personal Email</label>
              <input
                type="email"
                className="form-input"
                placeholder="rollnumber@psgcas.ac.in"
                value={regForm.email}
                onChange={(e) => setRegForm({ ...regForm, email: e.target.value })}
                required
              />
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <div className="form-group">
                <label className="form-label">Department</label>
                <select
                  className="form-select"
                  value={regForm.departmentId}
                  onChange={(e) => setRegForm({ ...regForm, departmentId: e.target.value })}
                  required
                >
                  {departments.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="form-group">
                <label className="form-label">Batch Year</label>
                <input
                  type="text"
                  className="form-input"
                  placeholder="e.g. 2024-2027"
                  value={regForm.batchYear}
                  onChange={(e) => setRegForm({ ...regForm, batchYear: e.target.value })}
                  required
                />
              </div>
            </div>
            <div className="form-group">
              <label className="form-label">Password (min 8 characters)</label>
              <PasswordInput
                value={regForm.password}
                onChange={(e) => setRegForm({ ...regForm, password: e.target.value })}
                minLength={8}
                required
              />
            </div>
            <div className="form-group">
              <label className="form-label">Confirm Password</label>
              <PasswordInput
                value={regForm.confirmPassword}
                onChange={(e) => setRegForm({ ...regForm, confirmPassword: e.target.value })}
                minLength={8}
                required
              />
            </div>
            <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
              <button type="submit" className="btn btn-primary" disabled={submitting}>
                {submitting ? 'Creating Account...' : 'Create Student Account'}
              </button>
              <button type="button" className="btn btn-secondary" onClick={() => switchMode('login')}>
                Back to Login
              </button>
            </div>
          </form>
        )}

        {mode === 'setup-admin' && (
          <form onSubmit={handleSetupAdmin}>
            <h2 style={{ margin: '0 0 8px', fontSize: 17 }}>Initial Administrator Setup</h2>
            <p style={{ margin: '0 0 14px', fontSize: 12.5, color: 'var(--text-secondary)' }}>
              Creates the primary Super Administrator account. This one-time setup locks automatically once completed.
            </p>
            <div className="form-group">
              <label className="form-label">Admin Username</label>
              <input
                type="text"
                className="form-input"
                value={adminForm.username}
                onChange={(e) => setAdminForm({ ...adminForm, username: e.target.value.toUpperCase() })}
                required
              />
            </div>
            <div className="form-group">
              <label className="form-label">Full Name</label>
              <input
                type="text"
                className="form-input"
                placeholder="Administrator full name"
                value={adminForm.fullName}
                onChange={(e) => setAdminForm({ ...adminForm, fullName: e.target.value })}
                required
              />
            </div>
            <div className="form-group">
              <label className="form-label">Official Email</label>
              <input
                type="email"
                className="form-input"
                value={adminForm.email}
                onChange={(e) => setAdminForm({ ...adminForm, email: e.target.value })}
                required
              />
            </div>
            {setupStatus.requiresSetupKey && (
              <div className="form-group">
                <label className="form-label">Server Setup Key</label>
                <PasswordInput
                  value={adminForm.setupKey}
                  onChange={(e) => setAdminForm({ ...adminForm, setupKey: e.target.value })}
                  required
                />
              </div>
            )}
            <div className="form-group">
              <label className="form-label">Password (min 8 characters)</label>
              <PasswordInput
                value={adminForm.password}
                onChange={(e) => setAdminForm({ ...adminForm, password: e.target.value })}
                minLength={8}
                required
              />
            </div>
            <div className="form-group">
              <label className="form-label">Confirm Password</label>
              <PasswordInput
                value={adminForm.confirmPassword}
                onChange={(e) => setAdminForm({ ...adminForm, confirmPassword: e.target.value })}
                minLength={8}
                required
              />
            </div>
            <div style={{ display: 'flex', gap: 10 }}>
              <button type="submit" className="btn btn-primary" disabled={submitting}>
                {submitting ? 'Initializing...' : 'Create Admin Account'}
              </button>
              <button type="button" className="btn btn-secondary" onClick={() => switchMode('login')}>
                Cancel
              </button>
            </div>
          </form>
        )}

        {mode === 'register-admin' && (
          <form onSubmit={handleRegisterAdmin}>
            <h2 style={{ margin: '0 0 8px', fontSize: 17 }}>Admin Account Registration</h2>
            <p style={{ margin: '0 0 12px', fontSize: 12.5, color: 'var(--text-secondary)' }}>
              Enter an existing PSGCAS admin password to approve creating this new admin account.
            </p>
            <div className="form-group">
              <label className="form-label">Existing PSGCAS Admin Password (Approval)</label>
              <PasswordInput
                value={adminRegForm.authorizingPassword}
                onChange={(e) => setAdminRegForm({ ...adminRegForm, authorizingPassword: e.target.value })}
                required
              />
            </div>

            <hr style={{ border: 0, borderTop: '1px solid var(--border-subtle)', margin: '4px 0 14px' }} />

            <div className="form-group">
              <label className="form-label">Admin Username (Fixed)</label>
              <input
                type="text"
                className="form-input"
                value="PSGCAS"
                readOnly
                style={{ background: '#f8f9fb', fontWeight: 600 }}
              />
            </div>
            <div className="form-group">
              <label className="form-label">Full Name</label>
              <input
                type="text"
                className="form-input"
                placeholder="Administrator full name"
                value={adminRegForm.fullName}
                onChange={(e) => setAdminRegForm({ ...adminRegForm, fullName: e.target.value })}
                required
              />
            </div>
            <div className="form-group">
              <label className="form-label">Official Email</label>
              <input
                type="email"
                className="form-input"
                value={adminRegForm.email}
                onChange={(e) => setAdminRegForm({ ...adminRegForm, email: e.target.value })}
                required
              />
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <div className="form-group">
                <label className="form-label">Designation</label>
                <input
                  type="text"
                  className="form-input"
                  value={adminRegForm.designation}
                  onChange={(e) => setAdminRegForm({ ...adminRegForm, designation: e.target.value })}
                  required
                />
              </div>
              <div className="form-group">
                <label className="form-label">Role</label>
                <select
                  className="form-select"
                  value={adminRegForm.role}
                  onChange={(e) => setAdminRegForm({ ...adminRegForm, role: e.target.value })}
                >
                  <option value="admin">Admin</option>
                  <option value="department_admin">Department Admin</option>
                  <option value="super_admin">Super Admin</option>
                </select>
              </div>
            </div>
            <div className="form-group">
              <label className="form-label">Password (min 8 characters)</label>
              <PasswordInput
                value={adminRegForm.password}
                onChange={(e) => setAdminRegForm({ ...adminRegForm, password: e.target.value })}
                minLength={8}
                required
              />
            </div>
            <div className="form-group">
              <label className="form-label">Confirm Password</label>
              <PasswordInput
                value={adminRegForm.confirmPassword}
                onChange={(e) => setAdminRegForm({ ...adminRegForm, confirmPassword: e.target.value })}
                minLength={8}
                required
              />
            </div>
            <div style={{ display: 'flex', gap: 10 }}>
              <button type="submit" className="btn btn-primary" disabled={submitting}>
                {submitting ? 'Creating Admin...' : 'Create Admin Account'}
              </button>
              <button type="button" className="btn btn-secondary" onClick={() => switchMode('login')}>
                Back to Login
              </button>
            </div>
          </form>
        )}

        {mode === 'forgot' && (
          <form onSubmit={handleForgot}>
            <h2 style={{ margin: '0 0 8px', fontSize: 17 }}>Recover Account Password</h2>
            <p style={{ margin: '0 0 14px', fontSize: 12.5, color: 'var(--text-secondary)' }}>
              Enter your Roll Number, Admin Username, or registered email address.
              {!setupStatus.emailConfigured &&
                ' Note: Automated SMTP email is currently not configured on this server; contact the PSG CAS Administrator for a manual password reset if needed.'}
            </p>
            <div className="form-group">
              <input
                type="text"
                className="form-input"
                placeholder="e.g. 24BCC501 or email@psgcas.ac.in"
                value={forgotIdentifier}
                onChange={(e) => setForgotIdentifier(e.target.value)}
                required
              />
            </div>
            <div style={{ display: 'flex', gap: 10 }}>
              <button type="submit" className="btn btn-primary" disabled={submitting}>
                {submitting ? 'Sending...' : 'Request Reset Link'}
              </button>
              <button type="button" className="btn btn-secondary" onClick={() => switchMode('login')}>
                Back to Login
              </button>
            </div>
          </form>
        )}
      </div>

      <button
        type="button"
        className="login-help-fab"
        title="Portal Help"
        onClick={() => setShowHelp((v) => !v)}
      >
        ?
      </button>

      {showHelp && (
        <div
          className="card"
          style={{
            position: 'fixed',
            right: 20,
            bottom: 64,
            width: 310,
            zIndex: 50,
            fontSize: 12.5,
          }}
        >
          <strong style={{ display: 'block', marginBottom: 6 }}>PSG CAS – Voice of Campus Help</strong>
          <ul style={{ margin: 0, paddingLeft: 18, color: 'var(--text-secondary)' }}>
            <li>Students sign in using their college Roll Number (e.g. <code>24BCC501</code>).</li>
            <li>Authorized Administrators sign in with their Admin Username (e.g. <code>PSGCAS</code>).</li>
            <li>Anonymous complaints &amp; feedback mask your identity from all administrators while keeping status tracking active for you.</li>
          </ul>
        </div>
      )}
    </div>
  );
}
