import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { adminApi, setUnauthorizedHandler } from './api.js';

const AuthContext = createContext(null);
export const useAuth = () => useContext(AuthContext);

/** Who is logged in, plus the table definitions once logged in. */
export function AuthProvider({ children }) {
  const [state, setState] = useState({ loading: true, user: null, environment: null, disabledMessage: null });
  const [tables, setTables] = useState(null);

  const refresh = useCallback(async () => {
    try {
      const data = await adminApi.get('/me');
      setState({ loading: false, user: data.user, environment: data.environment, disabledMessage: null });
    } catch (err) {
      setState({ loading: false, user: null, environment: null, disabledMessage: err.status === 503 ? err.message : null });
    }
  }, []);

  useEffect(() => {
    refresh();
    setUnauthorizedHandler(() => setState((s) => ({ ...s, user: null })));
  }, [refresh]);

  // Table definitions (columns, labels, help) are loaded once after logging in.
  useEffect(() => {
    if (!state.user) {
      setTables(null);
      return;
    }
    let cancelled = false;
    adminApi
      .get('/tables')
      .then((t) => !cancelled && setTables(t))
      .catch(() => !cancelled && setTables([]));
    return () => {
      cancelled = true;
    };
  }, [state.user]);

  const login = useCallback(
    async (email, password) => {
      await adminApi.post('/login', { email, password });
      await refresh();
    },
    [refresh]
  );

  const logout = useCallback(async () => {
    await adminApi.post('/logout').catch(() => {});
    setState((s) => ({ ...s, user: null }));
  }, []);

  const value = useMemo(
    () => ({
      ...state,
      tables,
      tableMap: Object.fromEntries((tables || []).map((t) => [t.name, t])),
      login,
      logout,
      refresh,
    }),
    [state, tables, login, logout, refresh]
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
