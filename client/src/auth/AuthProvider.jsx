import { useCallback, useEffect, useMemo, useState } from 'react';
import api from '../services/api';
import { AuthContext, TOKEN_KEY, USER_KEY } from './authContext';

const readStoredUser = () => {
  try {
    return JSON.parse(localStorage.getItem(USER_KEY));
  } catch {
    return null;
  }
};

export default function AuthProvider({ children }) {
  const [token, setToken] = useState(() => localStorage.getItem(TOKEN_KEY));
  const [user, setUser] = useState(() => (localStorage.getItem(TOKEN_KEY) ? readStoredUser() : null));
  // true right after a manual logout, so guards do not remember the old user's page
  const [loggedOut, setLoggedOut] = useState(false);

  const clearSession = useCallback(() => {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
    setToken(null);
    setUser(null);
  }, []);

  const logout = useCallback(() => {
    clearSession();
    setLoggedOut(true);
  }, [clearSession]);

  // On page load, confirm the stored token is still valid (not expired, account not deleted)
  useEffect(() => {
    if (!token) return undefined;
    let cancelled = false;
    api
      .get('/api/crew/me')
      .then((res) => {
        if (cancelled) return;
        setUser(res.data);
        localStorage.setItem(USER_KEY, JSON.stringify(res.data));
      })
      .catch((err) => {
        if (!cancelled && err.response?.status === 401) clearSession();
      });
    return () => {
      cancelled = true;
    };
  }, [token, clearSession]);

  const login = useCallback(async (email, password) => {
    const res = await api.post('/api/crew/login', { email, password });
    localStorage.setItem(TOKEN_KEY, res.data.token);
    localStorage.setItem(USER_KEY, JSON.stringify(res.data.user));
    setToken(res.data.token);
    setUser(res.data.user);
    setLoggedOut(false);
    return res.data.user;
  }, []);

  const value = useMemo(
    () => ({ user, token, loggedOut, login, logout }),
    [user, token, loggedOut, login, logout]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
