import { logError, logWarning } from '../services/loggerService';
import { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import { setTenantSlug, api } from '../services/apiService';

const TenantContext = createContext(null);

export function TenantProvider({ children }) {
  const { tenantSlug: routeSlug } = useParams();
  const location = useLocation();
  const navigate = useNavigate();

  // Obtener slug de URL o localStorage (sin fallback específico)
  const effectiveSlug = routeSlug || localStorage.getItem('tenant_slug');
  const [slug, setSlugState] = useState(effectiveSlug);
  const [tenantInfo, setTenantInfo] = useState(null);
  const [loadingTenant, setLoadingTenant] = useState(true);
  const [tenantError, setTenantError] = useState(null);

  useEffect(() => {
    if (routeSlug && routeSlug !== slug) {
      setSlugState(routeSlug);
    }
  }, [routeSlug, slug]);

  const markTenantInactive = useCallback((msg = 'Soda no encontrada o inactiva') => {
    setTenantError(msg);
    setLoadingTenant(false);
  }, []);

  const revalidateTenant = useCallback(async ({ silent = false } = {}) => {
    if (!slug) {
      setLoadingTenant(false);
      return false;
    }

    if (!silent) setLoadingTenant(true);
    try {
      const data = await api.get(`/public/tenant/info/${slug}`);
      setTenantError(null);
      setTenantInfo(data);
      setLoadingTenant(false);
      return true;
    } catch (err) {
      console.warn(`Info del tenant '${slug}':`, err.message);
      const errMsg = (err.response?.error || err.originalMessage || err.message || '').toLowerCase();
      if (
        err.tenantInactive ||
        err.response?.tenantInactive ||
        errMsg.includes('soda no encontrada') ||
        errMsg.includes('tenant no encontrado') ||
        errMsg.includes('inactiva')
      ) {
        setTenantError('Soda no encontrada o inactiva');
        setLoadingTenant(false);
        return false;
      }
      // Si el backend es una versión previa o error temporal, usar fallback solo si no teníamos info
      setTenantInfo(prev => prev || {
        slug,
        nombre: slug.charAt(0).toUpperCase() + slug.slice(1),
        workflow_type: 'estandar'
      });
      setLoadingTenant(false);
      return true;
    }
  }, [slug]);

  useEffect(() => {
    if (!slug) {
      setLoadingTenant(false);
      return;
    }
    setTenantSlug(slug);
    revalidateTenant({ silent: false });
  }, [slug, revalidateTenant]);

  // Revalidar estado del tenant al navegar a /login (ej. al cerrar sesión o cambiar de usuario)
  useEffect(() => {
    if (!slug) return;
    if (location.pathname.endsWith('/login')) {
      revalidateTenant({ silent: true });
    }
  }, [location.pathname, slug, revalidateTenant]);

  // Escuchar notificación global cuando la API detecta que el tenant fue deshabilitado
  useEffect(() => {
    const handleTenantInactive = (ev) => {
      markTenantInactive(ev?.detail?.message || 'Soda no encontrada o inactiva');
    };
    window.addEventListener('ticomenu:tenant-inactive', handleTenantInactive);
    return () => window.removeEventListener('ticomenu:tenant-inactive', handleTenantInactive);
  }, [markTenantInactive]);

  const tenantPath = (subpath = '') => {
    const cleanSub = subpath.startsWith('/') ? subpath : `/${subpath}`;
    if (!slug) return cleanSub;
    return `/${slug}${cleanSub === '/' ? '' : cleanSub}`;
  };

  const changeTenant = (newSlug) => {
    if (!newSlug) return;
    setSlugState(newSlug);
    setTenantSlug(newSlug);
    navigate(`/${newSlug}/login`);
  };

  return (
    <TenantContext.Provider value={{
      tenantSlug: slug,
      tenantInfo,
      loadingTenant,
      tenantError,
      tenantPath,
      changeTenant,
      revalidateTenant,
      markTenantInactive
    }}>
      {children}
    </TenantContext.Provider>
  );
}

export function useTenant() {
  const context = useContext(TenantContext);
  if (!context) {
    const fallbackSlug = localStorage.getItem('tenant_slug');
    if (!fallbackSlug) {
      return {
        tenantSlug: null,
        tenantInfo: null,
        loadingTenant: false,
        tenantError: 'No hay tenant seleccionado',
        tenantPath: (subpath = '') => subpath,
        changeTenant: () => {},
        revalidateTenant: async () => false,
        markTenantInactive: () => {}
      };
    }
    return {
      tenantSlug: fallbackSlug,
      tenantInfo: { slug: fallbackSlug, nombre: fallbackSlug.charAt(0).toUpperCase() + fallbackSlug.slice(1) },
      loadingTenant: false,
      tenantError: null,
      tenantPath: (subpath = '') => `/${fallbackSlug}${subpath.startsWith('/') ? subpath : '/' + subpath}`,
      changeTenant: () => {},
      revalidateTenant: async () => true,
      markTenantInactive: () => {}
    };
  }
  return context;
}
