import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { PageLoader } from './components/PageLoader';
import { LoginPage } from './pages/LoginPage';
import { ResetPasswordPage } from './pages/ResetPasswordPage';
import { StudentDashboardPage } from './pages/StudentDashboardPage';
import { SubmitComplaintPage } from './pages/SubmitComplaintPage';
import { MyComplaintsPage } from './pages/MyComplaintsPage';
import { ComplaintDetailPage } from './pages/ComplaintDetailPage';
import { SubmitFeedbackPage, MyFeedbackPage } from './pages/FeedbackPages';
import { FillFeedbackFormPage } from './pages/FillFeedbackFormPage';
import { ProfilePage } from './pages/ProfilePage';
import { NotificationsPage } from './pages/NotificationsPage';
import { AdminDashboardPage } from './pages/AdminDashboardPage';
import { AdminComplaintsPage } from './pages/AdminComplaintsPage';
import { AdminFeedbackPage } from './pages/AdminFeedbackPage';
import { AdminFeedbackFormsPage } from './pages/AdminFeedbackFormsPage';
import { AdminNotificationsPage } from './pages/AdminNotificationsPage';
import { AdminDepartmentsPage, AdminAccountsPage, AdminAuditLogsPage } from './pages/AdminManagePage';

function ProtectedRoute({ children, allowRole }) {
  const { user, accountType, loading } = useAuth();
  if (loading) return null;
  if (!user) return <Navigate to="/login" replace />;
  if (allowRole && accountType !== allowRole) {
    return <Navigate to={accountType === 'admin' ? '/admin' : '/'} replace />;
  }
  return children;
}

function PublicOnlyRoute({ children }) {
  const { user, accountType, loading } = useAuth();
  if (loading) return null;
  if (user) return <Navigate to={accountType === 'admin' ? '/admin' : '/'} replace />;
  return children;
}

function PostLoginLoaderOverlay() {
  const { loginTransition } = useAuth();
  if (!loginTransition?.visible) return null;
  return <PageLoader overlay exiting={loginTransition.exiting} message={loginTransition.message} />;
}

export function App() {
  return (
    <AuthProvider>
      <PostLoginLoaderOverlay />
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<PublicOnlyRoute><LoginPage defaultPortal="student" /></PublicOnlyRoute>} />
          <Route path="/admin/login" element={<PublicOnlyRoute><LoginPage defaultPortal="admin" /></PublicOnlyRoute>} />
          <Route path="/reset-password" element={<ResetPasswordPage />} />

          {/* Student routes */}
          <Route path="/" element={<ProtectedRoute allowRole="student"><StudentDashboardPage /></ProtectedRoute>} />
          <Route path="/submit-complaint" element={<ProtectedRoute allowRole="student"><SubmitComplaintPage /></ProtectedRoute>} />
          <Route path="/my-complaints" element={<ProtectedRoute allowRole="student"><MyComplaintsPage /></ProtectedRoute>} />
          <Route path="/submit-feedback" element={<ProtectedRoute allowRole="student"><SubmitFeedbackPage /></ProtectedRoute>} />
          <Route path="/my-feedback" element={<ProtectedRoute allowRole="student"><MyFeedbackPage /></ProtectedRoute>} />
          <Route path="/feedback-forms/:id" element={<ProtectedRoute allowRole="student"><FillFeedbackFormPage /></ProtectedRoute>} />

          {/* Shared authenticated routes */}
          <Route path="/complaints/:id" element={<ProtectedRoute><ComplaintDetailPage /></ProtectedRoute>} />
          <Route path="/profile" element={<ProtectedRoute><ProfilePage /></ProtectedRoute>} />

          {/* Admin routes */}
          <Route path="/admin" element={<ProtectedRoute allowRole="admin"><AdminDashboardPage /></ProtectedRoute>} />
          <Route path="/admin/complaints" element={<ProtectedRoute allowRole="admin"><AdminComplaintsPage /></ProtectedRoute>} />
          <Route path="/admin/feedback" element={<ProtectedRoute allowRole="admin"><AdminFeedbackPage /></ProtectedRoute>} />
          <Route path="/admin/feedback-forms" element={<ProtectedRoute allowRole="admin"><AdminFeedbackFormsPage /></ProtectedRoute>} />
          <Route path="/notifications" element={<ProtectedRoute allowRole="admin"><NotificationsPage /></ProtectedRoute>} />
          <Route path="/admin/notifications" element={<ProtectedRoute allowRole="admin"><AdminNotificationsPage /></ProtectedRoute>} />
          <Route path="/admin/departments" element={<ProtectedRoute allowRole="admin"><AdminDepartmentsPage /></ProtectedRoute>} />
          <Route path="/admin/accounts" element={<ProtectedRoute allowRole="admin"><AdminAccountsPage /></ProtectedRoute>} />
          <Route path="/admin/audit-logs" element={<ProtectedRoute allowRole="admin"><AdminAuditLogsPage /></ProtectedRoute>} />

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
