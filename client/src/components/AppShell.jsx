import React, { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Bell,
  MessageSquare,
  ChevronDown,
  LogOut,
  User,
  ShieldCheck,
  LayoutDashboard,
  FilePlus2,
  ClipboardList,
  MessageSquarePlus,
  Building2,
  Users,
  ScrollText,
  Send,
  FileSpreadsheet,
  Home,
  LayoutGrid,
} from 'lucide-react';

function SidebarToggleIcon({ open }) {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect x="3" y="3" width="18" height="18" rx="3" />
      {open ? (
        <path d="M3 6a3 3 0 0 1 3-3h3v18H6a3 3 0 0 1-3-3V6z" fill="currentColor" stroke="none" />
      ) : (
        <line x1="9" y1="3" x2="9" y2="21" />
      )}
    </svg>
  );
}
import { useAuth } from '../context/AuthContext';
import { api } from '../api/client';
import { formatDateTime } from './StatusBadge';
import { CampusFooter } from './CampusFooter';
import { PsgParticleOrb } from './PsgParticleOrb';

function getInitials(user, accountType) {
  if (!user) return 'VC';
  if (accountType === 'student' || user.rollNumber) {
    const roll = String(user.rollNumber || '').trim();
    if (roll) return roll.slice(-2).toUpperCase();
  }
  if (accountType === 'admin') {
    if (user.role === 'super_admin') return 'SA';
    if (user.role === 'department_admin') return 'DA';
    if (user.role === 'admin') return 'AD';
  }
  const fullName = String(user.fullName || '').trim();
  const parts = fullName ? fullName.split(/\s+/) : [];
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  if (fullName) return fullName.slice(0, 2).toUpperCase();
  return (user.username || 'AD').slice(0, 2).toUpperCase();
}

let lastMobileSliderIndex = 0;

export function AppShell({ title, breadcrumb, action, hideHeaderCard = false, children }) {
  const { user, accountType, unreadNotifications, setUnreadNotifications, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const [notifOpen, setNotifOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(() => {
    try {
      const saved = localStorage.getItem('voc_sidebar_open');
      if (saved !== null) return saved === 'true';
    } catch {
      // Ignore storage errors
    }
    return typeof window !== 'undefined' ? window.innerWidth > 860 : true;
  });
  const [notifications, setNotifications] = useState([]);
  const [loadingNotifs, setLoadingNotifs] = useState(false);

  function toggleSidebar() {
    setSidebarOpen((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('voc_sidebar_open', String(next));
      } catch {
        // Ignore
      }
      return next;
    });
  }

  const notifRef = useRef(null);
  const userRef = useRef(null);

  useEffect(() => {
    function handleOutside(e) {
      if (notifRef.current && !notifRef.current.contains(e.target)) setNotifOpen(false);
      if (userRef.current && !userRef.current.contains(e.target)) setUserMenuOpen(false);
    }
    function handleResize() {
      if (window.innerWidth <= 860) {
        setSidebarOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('resize', handleResize);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('resize', handleResize);
    };
  }, []);

  // Real-time Server-Sent Events stream + fallback sync so notifications arrive instantly
  useEffect(() => {
    let active = true;
    async function syncNotifications() {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      try {
        const data = await api.getNotifications();
        if (!active) return;
        setUnreadNotifications(data.unreadCount || 0);
        if (notifOpen) {
          setNotifications(data.notifications || []);
        }
      } catch {
        // Ignore transient network errors during background poll
      }
    }
    syncNotifications();

    let source = null;
    if (typeof EventSource !== 'undefined') {
      source = new EventSource('/api/notifications/stream', { withCredentials: true });
      source.addEventListener('notification', (event) => {
        if (!active) return;
        try {
          const payload = JSON.parse(event.data || '{}');
          if (payload.notification) {
            setUnreadNotifications((prev) => prev + 1);
            setNotifications((prev) => [payload.notification, ...prev.filter((n) => n.id !== payload.notification.id)]);
          }
        } catch {
          syncNotifications();
        }
      });
    }

    const timer = setInterval(syncNotifications, 30000);
    window.addEventListener('focus', syncNotifications);
    return () => {
      active = false;
      if (source) source.close();
      clearInterval(timer);
      window.removeEventListener('focus', syncNotifications);
    };
  }, [notifOpen, setUnreadNotifications]);

  async function toggleNotifPopover() {
    const next = !notifOpen;
    setNotifOpen(next);
    setUserMenuOpen(false);
    if (next) {
      setLoadingNotifs(true);
      try {
        const data = await api.getNotifications();
        setNotifications(data.notifications || []);
        setUnreadNotifications(data.unreadCount || 0);
      } catch {
        // Ignore transient fetch errors in popover
      } finally {
        setLoadingNotifs(false);
      }
    }
  }

  async function handleNotifClick(n) {
    if (!n.isRead) {
      try {
        const res = await api.markNotificationRead(n.id);
        setUnreadNotifications(res.unreadCount);
        setNotifications((prev) => prev.map((item) => (item.id === n.id ? { ...item, isRead: true } : item)));
      } catch {
        // Ignore
      }
    }
    setNotifOpen(false);
    if (n.relatedEntityType === 'complaint' && n.relatedEntityId) {
      navigate(`/complaints/${n.relatedEntityId}`);
    } else if (n.relatedEntityType === 'feedback_form' && n.relatedEntityId) {
      navigate(accountType === 'admin' ? '/admin/feedback-forms' : `/feedback-forms/${n.relatedEntityId}`);
    } else if (n.relatedEntityType === 'feedback') {
      navigate(accountType === 'admin' ? '/admin/feedback' : '/my-feedback');
    }
  }

  async function handleMarkAllRead() {
    try {
      await api.markAllNotificationsRead();
      setUnreadNotifications(0);
      setNotifications((prev) => prev.map((item) => ({ ...item, isRead: true })));
    } catch {
      // Ignore
    }
  }

  const studentSections = [
    {
      heading: 'Portal',
      items: [
        { to: '/', label: 'Dashboard', icon: LayoutDashboard },
        { to: '/submit-complaint', label: 'Submit Complaint', icon: FilePlus2 },
        { to: '/my-complaints', label: 'My Complaints', icon: ClipboardList },
        { to: '/submit-feedback', label: 'Submit Feedback', icon: MessageSquarePlus },
        { to: '/my-feedback', label: 'My Feedback', icon: MessageSquare },
      ],
    },
    {
      heading: 'Account',
      items: [{ to: '/profile', label: 'Profile & Security', icon: User }],
    },
  ];

  const adminSections = [
    {
      heading: 'Overview',
      items: [
        { to: '/admin', label: 'Dashboard', icon: LayoutDashboard },
        { to: '/admin/complaints', label: 'Complaints Queue', icon: ClipboardList },
        { to: '/admin/feedback', label: 'Feedback Inbox', icon: MessageSquare },
        { to: '/admin/feedback-forms', label: 'Feedback Forms', icon: FileSpreadsheet },
        { to: '/notifications', label: 'Notifications', icon: Bell, badge: unreadNotifications },
        { to: '/admin/notifications', label: 'Send Notifications', icon: Send },
      ],
    },
    {
      heading: 'Administration',
      items: [
        { to: '/admin/departments', label: 'Departments', icon: Building2 },
        { to: '/admin/accounts', label: 'Accounts', icon: Users },
        { to: '/admin/audit-logs', label: 'Audit Logs', icon: ScrollText },
        { to: '/profile', label: 'Profile & Security', icon: User },
      ],
    },
  ];

  const sections = accountType === 'admin' ? adminSections : studentSections;
  const mobileNavItems =
    accountType === 'admin'
      ? [
          { to: '/admin', label: 'Home', icon: Home },
          { to: '/admin/complaints', label: 'Complaints', icon: ClipboardList },
          { to: '/admin/feedback', label: 'Inbox', icon: MessageSquare },
          { to: '/notifications', label: 'Alerts', icon: Bell, badge: unreadNotifications },
        ]
      : [
          { to: '/', label: 'Home', icon: Home },
          { to: '/submit-complaint', label: 'Submit Complaint', icon: FilePlus2 },
          { to: '/submit-feedback', label: 'Submit Feedback', icon: MessageSquarePlus },
        ];
  const isDirectMobileRoute = mobileNavItems.some((item) => location.pathname === item.to);
  const directMobileIndex = mobileNavItems.findIndex((item) => location.pathname === item.to);
  const totalMobileTabs = mobileNavItems.length + 1;
  const activeMobileIndex = sidebarOpen || directMobileIndex === -1 ? mobileNavItems.length : directMobileIndex;
  const [sliderIndex, setSliderIndex] = useState(() =>
    Math.min(lastMobileSliderIndex, totalMobileTabs - 1)
  );
  const [sliderMoving, setSliderMoving] = useState(false);

  useEffect(() => {
    if (lastMobileSliderIndex === activeMobileIndex && sliderIndex === activeMobileIndex) {
      return undefined;
    }
    setSliderMoving(true);
    let raf2 = null;
    const raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => {
        lastMobileSliderIndex = activeMobileIndex;
        setSliderIndex(activeMobileIndex);
      });
    });
    const settleTimer = setTimeout(() => setSliderMoving(false), 440);
    return () => {
      cancelAnimationFrame(raf1);
      if (raf2) cancelAnimationFrame(raf2);
      clearTimeout(settleTimer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeMobileIndex]);

  const displayLabel = (user?.fullName || user?.username || user?.rollNumber || '').trim();

  return (
    <div>
      <header className="topbar">
        <div className="topbar-left">
          <Link to={accountType === 'admin' ? '/admin' : '/'} className="topbar-brand" style={{ textDecoration: 'none' }}>
            <img src="/psg-cas-logo.png" alt="PSG CAS" />
            <span>Voice of Campus</span>
          </Link>
        </div>

        <div className="topbar-right">
          <div className="popover-wrap" ref={notifRef}>
            <button
              type="button"
              className="icon-btn"
              aria-label="Notifications"
              onClick={toggleNotifPopover}
              title="Notifications"
            >
              <Bell size={18} />
              {unreadNotifications > 0 && (
                <span className="notif-badge">{unreadNotifications > 99 ? '99+' : unreadNotifications}</span>
              )}
            </button>

            {notifOpen && (
              <div className="popover-menu">
                <div
                  style={{
                    padding: '10px 14px',
                    borderBottom: '1px solid var(--border-subtle)',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                  }}
                >
                  <strong style={{ fontSize: 13.5 }}>Notifications</strong>
                  {unreadNotifications > 0 && (
                    <button
                      type="button"
                      className="btn btn-sm btn-secondary"
                      onClick={handleMarkAllRead}
                      style={{ padding: '3px 8px', fontSize: 11.5 }}
                    >
                      Mark all read
                    </button>
                  )}
                </div>
                <div style={{ maxHeight: 340, overflowY: 'auto' }}>
                  {loadingNotifs ? (
                    <div style={{ padding: 16, color: 'var(--text-muted)', textAlign: 'center' }}>Loading...</div>
                  ) : notifications.length === 0 ? (
                    <div style={{ padding: 18, color: 'var(--text-muted)', textAlign: 'center' }}>
                      No notifications yet.
                    </div>
                  ) : (
                    notifications.map((n) => (
                      <div
                        key={n.id}
                        onClick={() => handleNotifClick(n)}
                        style={{
                          padding: '10px 14px',
                          borderBottom: '1px solid var(--border-subtle)',
                          cursor: 'pointer',
                          background: n.isRead ? '#ffffff' : '#f0f7ff',
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                          <strong style={{ fontSize: 13, color: 'var(--text-primary)' }}>{n.title}</strong>
                          {!n.isRead && (
                            <span
                              style={{
                                width: 8,
                                height: 8,
                                borderRadius: '50%',
                                background: 'var(--brand-blue)',
                                marginTop: 5,
                                flexShrink: 0,
                              }}
                            />
                          )}
                        </div>
                        <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginTop: 3 }}>{n.message}</div>
                        <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 4 }}>
                          {formatDateTime(n.createdAt)}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>

          <div className="popover-wrap" ref={userRef}>
            <button
              type="button"
              className="user-pill-btn"
              onClick={() => {
                setUserMenuOpen((v) => !v);
                setNotifOpen(false);
              }}
            >
              <span className="user-pill-name">{displayLabel}</span>
              <span className="avatar-circle">{getInitials(user, accountType)}</span>
              <ChevronDown size={14} color="#6c757d" />
            </button>

            {userMenuOpen && (
              <div className="popover-menu popover-menu-sm">
                <div style={{ padding: '10px 14px', borderBottom: '1px solid var(--border-subtle)' }}>
                  <div style={{ fontWeight: 700, fontSize: 13 }}>{user?.fullName}</div>
                  <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                    {accountType === 'admin' ? `${user?.username} (${user?.role})` : user?.rollNumber}
                  </div>
                </div>
                <button
                  type="button"
                  className="nav-tab"
                  style={{ width: '100%', justifyContent: 'flex-start', padding: '10px 14px', borderRadius: 0 }}
                  onClick={() => {
                    setUserMenuOpen(false);
                    navigate('/profile');
                  }}
                >
                  <User size={15} />
                  <span>Profile & Security</span>
                </button>
                {accountType === 'admin' && (
                  <button
                    type="button"
                    className="nav-tab"
                    style={{ width: '100%', justifyContent: 'flex-start', padding: '10px 14px', borderRadius: 0 }}
                    onClick={() => {
                      setUserMenuOpen(false);
                      navigate('/admin/accounts');
                    }}
                  >
                    <ShieldCheck size={15} />
                    <span>Manage Accounts</span>
                  </button>
                )}
                <button
                  type="button"
                  className="nav-tab"
                  style={{
                    width: '100%',
                    justifyContent: 'flex-start',
                    padding: '10px 14px',
                    borderRadius: 0,
                    color: 'var(--danger)',
                  }}
                  onClick={async () => {
                    const target = accountType === 'admin' ? '/admin/login' : '/login';
                    setUserMenuOpen(false);
                    await logout();
                    navigate(target);
                  }}
                >
                  <LogOut size={15} />
                  <span>Log out</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      <div className="app-workspace">
        <button
          type="button"
          className="body-sidebar-toggle"
          onClick={toggleSidebar}
          aria-label={sidebarOpen ? 'Hide sidebar' : 'Show sidebar'}
          title={sidebarOpen ? 'Hide sidebar' : 'Show sidebar'}
        >
          <SidebarToggleIcon open={sidebarOpen} />
        </button>

        <aside className={`sidebar ${sidebarOpen ? 'open' : 'collapsed'}`} aria-label="Sidebar navigation">
          <div className="sidebar-inner">
            {sections.map((section) => (
              <div key={section.heading} className="sidebar-section">
                <div className="sidebar-heading">{section.heading}</div>
                <div className="sidebar-list">
                  {section.items.map((item) => {
                    const Icon = item.icon;
                    const isActive =
                      item.to === '/' || item.to === '/admin'
                        ? location.pathname === item.to
                        : location.pathname.startsWith(item.to);
                    return (
                      <Link
                        key={item.to}
                        to={item.to}
                        className={`sidebar-item ${isActive ? 'active' : ''}`}
                        onClick={() => {
                          if (window.innerWidth <= 860) setSidebarOpen(false);
                        }}
                      >
                        <Icon size={16} />
                        <span style={{ flex: 1 }}>{item.label}</span>
                        {item.badge > 0 && (
                          <span
                            style={{
                              minWidth: 18,
                              height: 18,
                              padding: '0 6px',
                              borderRadius: 999,
                              background: '#dc2626',
                              color: '#ffffff',
                              fontSize: 11,
                              fontWeight: 700,
                              display: 'inline-flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                            }}
                          >
                            {item.badge > 99 ? '99+' : item.badge}
                          </span>
                        )}
                      </Link>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </aside>

        {sidebarOpen && (
          <div
            className="sidebar-backdrop"
            onClick={() => setSidebarOpen(false)}
            aria-hidden="true"
          />
        )}

        <div className="workspace-content">
          <main className={`page-shell ${sidebarOpen ? 'with-sidebar' : 'without-sidebar'}`}>
            {!hideHeaderCard && (
              <div className="page-header-card">
                <div>
                  <h1 className="page-header-title">{title}</h1>
                  <div className="page-breadcrumb">{breadcrumb}</div>
                </div>
                {action && <div>{action}</div>}
              </div>
            )}
            {children}
          </main>
          <CampusFooter />
        </div>
      </div>

      <a
        href="https://www.psgcas.ac.in/"
        target="_blank"
        rel="noopener noreferrer"
        className="psg-site-fab"
        aria-label="Visit PSG CAS Official Website"
        title="Visit PSG CAS Official Website (psgcas.ac.in)"
      >
        <img src="/psg-cas-logo.png" alt="PSG CAS" className="psg-site-fab-img" />
        <PsgParticleOrb size={86} />
        <span className="psg-site-fab-tip" aria-hidden="true">
          psgcas.ac.in ↗
        </span>
      </a>

      <nav className="mobile-bottom-nav" aria-label="Mobile navigation">
        <div className="mobile-nav-track">
          <span
            className={`mobile-nav-slider ${sliderMoving ? 'is-moving' : ''}`}
            aria-hidden="true"
            style={{
              width: `${100 / totalMobileTabs}%`,
              transform: `translate3d(${sliderIndex * 100}%, 0, 0)`,
            }}
          >
            <span className="mobile-nav-slider-bar" />
            <span className="mobile-nav-slider-pill" />
            <span className="mobile-nav-label mobile-nav-slider-spacer">Home</span>
          </span>

          {mobileNavItems.map((item) => {
            const Icon = item.icon;
            const isActive = !sidebarOpen && location.pathname === item.to;
            return (
              <Link
                key={item.to}
                to={item.to}
                className={`mobile-nav-item ${isActive ? 'active' : ''}`}
                onClick={() => setSidebarOpen(false)}
              >
                <span className="mobile-nav-icon-wrap">
                  <Icon size={18} strokeWidth={1.9} className="mobile-nav-svg" />
                  {item.badge > 0 && (
                    <span className="mobile-nav-badge">{item.badge > 99 ? '99+' : item.badge}</span>
                  )}
                </span>
                <span className="mobile-nav-label">{item.label}</span>
              </Link>
            );
          })}
          <button
            type="button"
            className={`mobile-nav-item ${sidebarOpen || !isDirectMobileRoute ? 'active' : ''}`}
            onClick={toggleSidebar}
            aria-label={sidebarOpen ? 'Close navigation menu' : 'Open more navigation options'}
          >
            <span className="mobile-nav-icon-wrap">
              <LayoutGrid size={18} strokeWidth={1.9} className="mobile-nav-svg" />
            </span>
            <span className="mobile-nav-label">More</span>
          </button>
        </div>
      </nav>
    </div>
  );
}
