import { useState, lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route, Navigate, Outlet, useLocation } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import { AuthProvider, useAuth } from './context/AuthContext';
import { AppProvider } from './context/AppContext';
import { TenantProvider, useTenant } from './context/TenantContext';
import { TenantAuthProvider } from './context/TenantAuthContext';
import { RolesProvider } from './context/RolesContext';
import { SuperadminAuthProvider } from './context/SuperadminAuthContext';
import { hasRecoveryParamsInUrl } from './services/supabaseTenantAuth';
import ProtectedRoute from './components/layout/ProtectedRoute';
import Sidebar from './components/layout/Sidebar';
import Topbar from './components/layout/Topbar';
import TenantBlockedScreen from './components/layout/TenantBlockedScreen';

// Lazy loading de páginas para mejorar performance
const LandingPortal = lazy(() => import('./pages/LandingPortal'));
const Login = lazy(() => import('./pages/Login'));
const Dashboard = lazy(() => import('./pages/Dashboard'));
const Mesas = lazy(() => import('./pages/Mesas'));
const Barra = lazy(() => import('./pages/Barra'));
const Delivery = lazy(() => import('./pages/Delivery'));
const ListaPedidos = lazy(() => import('./pages/Pedidos/ListaPedidos'));
const DetallePedido = lazy(() => import('./pages/Pedidos/DetallePedido'));
const ColaComandas = lazy(() => import('./pages/ColaComandas'));
const Facturacion = lazy(() => import('./pages/Facturacion'));
const Clientes = lazy(() => import('./pages/Clientes'));
const Productos = lazy(() => import('./pages/Productos'));
const Categorias = lazy(() => import('./pages/Categorias'));
const Usuarios = lazy(() => import('./pages/Usuarios'));
const RolesPermisos = lazy(() => import('./pages/RolesPermisos'));
const MetodosPago = lazy(() => import('./pages/MetodosPago'));
const Configuracion = lazy(() => import('./pages/Configuracion'));
const Reportes = lazy(() => import('./pages/Reportes'));
const SuperadminLogin = lazy(() => import('./pages/SuperadminLogin'));
const SuperadminDashboard = lazy(() => import('./pages/SuperadminDashboard'));
const SuperadminTenants = lazy(() => import('./pages/SuperadminTenants'));
const SuperadminTenantCreate = lazy(() => import('./pages/SuperadminTenantCreate'));
const SuperadminTenantDetail = lazy(() => import('./pages/SuperadminTenantDetail'));
const ResetPassword = lazy(() => import('./pages/ResetPassword'));

import './styles/globals.css';
import './styles/responsive.css';

// Componente de loading para Suspense
function PageLoader() {
  return (
    <div style={{ 
      display: 'flex', 
      justifyContent: 'center', 
      alignItems: 'center', 
      height: '100vh',
      flexDirection: 'column',
      gap: '16px'
    }}>
      <div style={{
        width: '40px',
        height: '40px',
        border: '3px solid var(--border)',
        borderTop: '3px solid var(--accent)',
        borderRadius: '50%',
        animation: 'spin 1s linear infinite'
      }} />
      <p style={{ color: 'var(--text-secondary)' }}>Cargando...</p>
    </div>
  );
}

// Redirección al módulo inicial según el rol del usuario
function RoleRedirect() {
  const { user } = useAuth();
  const { tenantPath } = useTenant();
  if (!user) return <Navigate to={tenantPath('/login')} replace />;

  // Rutas que tienen páginas reales en el sistema (excluyendo permisos funcionales)
  const NAVIGATION_ROUTES = [
    '/dashboard', '/mesas', '/barra', '/delivery', '/pedidos', '/productos',
    '/categorias', '/clientes', '/facturacion', '/usuarios', '/roles',
    '/metodos-pago', '/reportes', '/configuracion', '/cocina'
  ];

  // Filtrar rutas del usuario para obtener solo las que tienen páginas de navegación
  const navigationRoutes = user.rutas?.filter(ruta => NAVIGATION_ROUTES.includes(ruta)) || [];

  // Priorizar siempre /dashboard si el usuario tiene acceso
  const target = navigationRoutes.includes('/dashboard')
    ? '/dashboard'
    : (navigationRoutes[0] || '/login');

  return <Navigate to={tenantPath(target)} replace />;
}

function AppLayout() {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleMenuToggle = () => {
    if (typeof window !== 'undefined' && window.innerWidth <= 768) {
      setMobileOpen(v => !v);
    } else {
      setCollapsed(v => !v);
    }
  };

  return (
    <>
      <Sidebar
        collapsed={collapsed}
        mobileOpen={mobileOpen}
        onToggle={handleMenuToggle}
        onCloseMobile={() => setMobileOpen(false)}
      />
      <Topbar collapsed={collapsed} onMenuToggle={handleMenuToggle} />
      <main className={`main-content ${collapsed ? 'sidebar-collapsed' : ''}`}>
        <Outlet />
      </main>
    </>
  );
}

function TenantWrapper() {
  return (
    <TenantProvider>
      <RolesProvider>
        <Outlet />
      </RolesProvider>
    </TenantProvider>
  );
}

function TenantRoutes() {
  const { tenantPath, tenantError, tenantSlug } = useTenant();

  if (tenantError) {
    return <TenantBlockedScreen tenantSlug={tenantSlug} />;
  }

  return (
    <Suspense fallback={<PageLoader />}>
      <Routes>
        <Route path="/" element={<RoleRedirect />} />
        <Route path="/login" element={<Login />} />
        <Route element={<AppLayout />}>
          <Route path="/dashboard"     element={<ProtectedRoute ruta="/dashboard"><Dashboard /></ProtectedRoute>} />
          <Route path="/mesas"         element={<ProtectedRoute ruta="/mesas"><Mesas /></ProtectedRoute>} />
          <Route path="/barra"         element={<ProtectedRoute ruta="/barra"><Barra /></ProtectedRoute>} />
          <Route path="/delivery"      element={<ProtectedRoute ruta="/delivery"><Delivery /></ProtectedRoute>} />
          <Route path="/pedidos"       element={<ProtectedRoute ruta="/pedidos"><ListaPedidos /></ProtectedRoute>} />
          <Route path="/pedidos/:id"   element={<ProtectedRoute ruta="/pedidos"><DetallePedido /></ProtectedRoute>} />
          <Route path="/cocina"        element={<ProtectedRoute ruta="/cocina"><ColaComandas /></ProtectedRoute>} />
          <Route path="/facturacion"   element={<ProtectedRoute ruta="/facturacion"><Facturacion /></ProtectedRoute>} />
          <Route path="/clientes"      element={<ProtectedRoute ruta="/clientes"><Clientes /></ProtectedRoute>} />
          <Route path="/productos"     element={<ProtectedRoute ruta="/productos"><Productos /></ProtectedRoute>} />
          <Route path="/categorias"    element={<ProtectedRoute ruta="/categorias"><Categorias /></ProtectedRoute>} />
          <Route path="/usuarios"      element={<ProtectedRoute ruta="/usuarios" roles={['Admin']}><Usuarios /></ProtectedRoute>} />
          <Route path="/roles"         element={<ProtectedRoute ruta="/roles" roles={['Admin']}><RolesPermisos /></ProtectedRoute>} />
          <Route path="/metodos-pago"  element={<ProtectedRoute ruta="/metodos-pago"><MetodosPago /></ProtectedRoute>} />
          <Route path="/reportes"      element={<ProtectedRoute ruta="/reportes"><Reportes /></ProtectedRoute>} />
          <Route path="/configuracion" element={<ProtectedRoute ruta="/configuracion"><Configuracion /></ProtectedRoute>} />
          <Route path="/no-autorizado" element={
            <div className="page-container" style={{ textAlign:'center', paddingTop:80 }}>
              <h2 style={{ color:'var(--danger)' }}>🚫 Acceso no autorizado</h2>
              <p style={{ color:'var(--text-secondary)', marginTop:8 }}>No tenés permisos para ver esta página.</p>
            </div>
          } />
          <Route path="*" element={<Navigate to={tenantPath('/')} replace />} />
        </Route>
      </Routes>
    </Suspense>
  );
}

function RootRoute() {
  const location = useLocation();

  if (hasRecoveryParamsInUrl(location.hash, location.search)) {
    return <Navigate to="/reset-password" replace />;
  }

  return <LandingPortal />;
}

export default function App() {
  const appVersion = typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '0.0.0';
  const appCommit = typeof __APP_COMMIT__ !== 'undefined' ? __APP_COMMIT__ : 'unknown';
  const appBranch = typeof __APP_BRANCH__ !== 'undefined' ? __APP_BRANCH__ : 'unknown';
  const appBuildTime = typeof __APP_BUILD_TIME__ !== 'undefined' ? __APP_BUILD_TIME__ : '';

  return (
    <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <TenantAuthProvider>
        <AuthProvider>
          <AppProvider>
            <Toaster position="top-right" toastOptions={{
              style: { background: 'var(--bg-card)', color: 'var(--text-primary)', border: '1px solid var(--border)' },
              success: { iconTheme: { primary: 'var(--success)', secondary: '#fff' } },
              error:   { iconTheme: { primary: 'var(--danger)', secondary: '#fff' } },
            }} />
            <Suspense fallback={<PageLoader />}>
              <Routes>
                <Route path="/superadmin/*" element={
                  <SuperadminAuthProvider>
                    <Outlet />
                  </SuperadminAuthProvider>
                }>
                  <Route path="login" element={<SuperadminLogin />} />
                  <Route path="dashboard" element={<SuperadminDashboard />} />
                  <Route path="tenants" element={<SuperadminTenants />} />
                  <Route path="tenants/new" element={<SuperadminTenantCreate />} />
                  <Route path="tenants/:slug" element={<SuperadminTenantDetail />} />
                </Route>
                <Route path="/reset-password" element={<ResetPassword />} />
                <Route path="/" element={<RootRoute />} />
                <Route path="/:tenantSlug/*" element={<TenantWrapper />}>
                  <Route path="*" element={<TenantRoutes />} />
                </Route>
                <Route path="/login" element={<Navigate to="/sodalatica/login" replace />} />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </Suspense>
            <footer
              id="app-build-info"
              hidden
              aria-hidden="true"
              style={{ display: 'none' }}
              data-version={appVersion}
              data-commit={appCommit}
              data-branch={appBranch}
              data-build-time={appBuildTime}
            >
              {`v${appVersion} (${appCommit}) · ${appBranch} · ${appBuildTime}`}
            </footer>
          </AppProvider>
        </AuthProvider>
      </TenantAuthProvider>
    </BrowserRouter>
  );
}
