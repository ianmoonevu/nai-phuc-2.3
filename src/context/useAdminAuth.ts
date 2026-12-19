import { useEffect, useRef, useState } from 'react';
import { apiRequest } from '../lib/serverApi';

export function useAdminAuth() {
  const [isAdminAuthenticated, setAuthenticated] = useState(false);
  const [adminUsername, setAdminUsername] = useState<string | null>(null);
  const generation = useRef(0);

  useEffect(() => {
    let disposed = false;
    const check = async () => {
      const ticket = ++generation.current;
      try {
        const res = await apiRequest<{ authenticated: boolean; username?: string }>('/api/auth/me');
        if (!disposed && ticket === generation.current) {
          setAuthenticated(Boolean(res.authenticated));
          setAdminUsername(res.authenticated ? res.username || null : null);
        }
      } catch {
        if (!disposed && ticket === generation.current) {
          setAuthenticated(false);
          setAdminUsername(null);
        }
      }
    };
    const focus = () => void check();
    window.addEventListener('focus', focus);
    void check();
    try {
      sessionStorage.removeItem('hoki_admin_auth_session');
    } catch {
      // ignore legacy flags
    }
    return () => {
      disposed = true;
      generation.current++;
      window.removeEventListener('focus', focus);
    };
  }, []);

  const loginAdmin = async (id: string, password: string): Promise<boolean> => {
    try {
      const res = await apiRequest<{ ok: boolean; username?: string }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ username: id.trim(), password })
      });
      const ok = Boolean(res.ok);
      setAuthenticated(ok);
      setAdminUsername(ok ? res.username || id.trim() : null);
      return ok;
    } catch {
      setAuthenticated(false);
      setAdminUsername(null);
      return false;
    }
  };

  const logoutAdmin = () => {
    generation.current++;
    setAuthenticated(false);
    setAdminUsername(null);
    void apiRequest('/api/auth/logout', { method: 'POST' }).catch(() => {
      // always cleared locally
    });
  };

  return { isAdminAuthenticated, adminUsername, loginAdmin, logoutAdmin };
}
