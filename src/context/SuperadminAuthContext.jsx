import { createContext, useContext, useState, useEffect } from 'react';
import { Outlet } from 'react-router-dom';

const SuperadminAuthContext = createContext(null);

export function SuperadminAuthProvider({ children }) {
  const [superadmin, setSuperadmin] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const checkSuperadminSession = async () => {
      try {
        const res = await fetch('/api/superadmin/me', {
          credentials: 'include'
        });
        console.log('[SuperadminAuthContext] /me status:', res.status);
        if (res.ok) {
          const data = await res.json();
          console.log('[SuperadminAuthContext] /me data:', data);
          setSuperadmin(data);
        } else {
          console.log('[SuperadminAuthContext] /me not ok:', res.status);
        }
      } catch (err) {
        console.log('[SuperadminAuthContext] /me error:', err);
      } finally {
        setLoading(false);
      }
    };

    checkSuperadminSession();
  }, []);

  const loginSuperadmin = async (email, password) => {
    try {
      const res = await fetch('/api/superadmin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ email, password })
      });

      const contentType = res.headers.get('content-type') || '';
      const data = contentType.includes('application/json')
        ? await res.json()
        : { error: await res.text() };
      console.log('[SuperadminAuthContext] login response:', { status: res.status, data });

      if (res.ok && data.success) {
        setSuperadmin(data.superadmin);
        return { ok: true };
      }

      return { ok: false, error: data.error || 'Error al iniciar sesión' };
    } catch (err) {
      return { ok: false, error: 'Error de conexión con el servidor' };
    }
  };

  const logoutSuperadmin = async () => {
    try {
      await fetch('/api/superadmin/logout', {
        method: 'POST',
        credentials: 'include'
      });
    } finally {
      setSuperadmin(null);
    }
  };

  return (
    <SuperadminAuthContext.Provider value={{ superadmin, loading, loginSuperadmin, logoutSuperadmin }}>
      {children || <Outlet />}
    </SuperadminAuthContext.Provider>
  );
}

export function useSuperadminAuth() {
  return useContext(SuperadminAuthContext);
}
