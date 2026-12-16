import React, { createContext, useContext, useEffect, useState, useCallback, useRef } from 'react';
import { api } from '../api/client';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [accountType, setAccountType] = useState(null);
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loginTransition, setLoginTransition] = useState({ visible: false, exiting: false, message: '' });
  const timersRef = useRef([]);

  const clearTransitionTimers = useCallback(() => {
    for (const id of timersRef.current) clearTimeout(id);
    timersRef.current = [];
  }, []);

  useEffect(() => () => clearTransitionTimers(), [clearTransitionTimers]);

  const refreshSession = useCallback(async () => {
    try {
      const data = await api.getMe();
      setUser(data.user);
      setAccountType(data.accountType);
      setUnreadNotifications(data.unreadNotifications || 0);
      return data;
    } catch {
      setUser(null);
      setAccountType(null);
      setUnreadNotifications(0);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshSession();
  }, [refreshSession]);

  const setAuthenticated = useCallback(
    (data) => {
      clearTransitionTimers();
      setUser(data.user);
      setAccountType(data.accountType);
      setUnreadNotifications(data.unreadNotifications || 0);

      const message =
        data.accountType === 'admin'
          ? 'Welcome back! Opening Admin Console...'
          : 'Welcome! Loading Student Portal...';
      setLoginTransition({ visible: true, exiting: false, message });

      const fadeTimer = setTimeout(() => {
        setLoginTransition((prev) => ({ ...prev, exiting: true }));
      }, 900);
      const hideTimer = setTimeout(() => {
        setLoginTransition({ visible: false, exiting: false, message: '' });
      }, 1200);
      timersRef.current = [fadeTimer, hideTimer];
    },
    [clearTransitionTimers]
  );

  const logout = useCallback(async () => {
    clearTransitionTimers();
    setLoginTransition({ visible: false, exiting: false, message: '' });
    try {
      await api.logout();
    } finally {
      setUser(null);
      setAccountType(null);
      setUnreadNotifications(0);
    }
  }, [clearTransitionTimers]);

  return (
    <AuthContext.Provider
      value={{
        user,
        accountType,
        unreadNotifications,
        setUnreadNotifications,
        loading,
        loginTransition,
        refreshSession,
        setAuthenticated,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
