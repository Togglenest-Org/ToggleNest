import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import authService from '../services/authService';

const AuthContext = createContext(null);

const TOKEN_KEY = 'togglNest_token';
const USER_KEY = 'togglNest_user';

const readUser = () => {
  if (typeof window === 'undefined') return null;
  const storedUser = localStorage.getItem(USER_KEY);
  if (!storedUser) return null;
  try {
    return JSON.parse(storedUser);
  } catch {
    return null;
  }
};

export function AuthProvider({ children }) {
  const [user, setUser] = useState(readUser);
  const [token, setToken] = useState(() =>
    typeof window === 'undefined' ? null : localStorage.getItem(TOKEN_KEY),
  );

  const login = useCallback((userData, jwtToken) => {
    const normalizedUser = {
      ...userData,
      role: userData?.role || 'member',
    };
    setUser(normalizedUser);
    setToken(jwtToken);
    localStorage.setItem(TOKEN_KEY, jwtToken);
    localStorage.setItem(USER_KEY, JSON.stringify(normalizedUser));
  }, []);

  const updateUser = useCallback((userData) => {
    setUser((prevUser) => {
      const updatedUser = {
        ...prevUser,
        ...userData,
        role: userData?.role || prevUser?.role || 'member',
      };
      localStorage.setItem(USER_KEY, JSON.stringify(updatedUser));
      return updatedUser;
    });
  }, []);

  const logout = useCallback(() => {
    setUser(null);
    setToken(null);
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
  }, []);

  // Hydrate live role and profile from the backend when a token is present
  useEffect(() => {
    if (!token) return undefined;

    let cancelled = false;
    authService
      .me(token)
      .then((freshUser) => {
        if (!cancelled && freshUser?._id) {
          updateUser(freshUser);
        }
      })
      .catch((err) => {
        if (!cancelled && err.status === 401) {
          logout();
        }
      });

    return () => {
      cancelled = true;
    };
  }, [token, updateUser, logout]);

  const role = user?.role || 'member';

  const hasRole = useCallback(
    (...allowedRoles) => Boolean(token) && allowedRoles.includes(role),
    [token, role],
  );

  const value = useMemo(
    () => ({
      user,
      token,
      role,
      isAuthenticated: Boolean(token),
      hasRole,
      login,
      updateUser,
      logout,
    }),
    [user, token, role, hasRole, login, updateUser, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside AuthProvider');
  return context;
}