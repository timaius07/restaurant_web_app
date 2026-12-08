import { NavLink, useNavigate } from 'react-router-dom';
import { useSuperadminAuth } from '../../context/SuperadminAuthContext';
import { LayoutDashboard, Building2, LogOut, ShieldCheck, User } from 'lucide-react';
import '../../styles/superadmin.css';

export default function SuperadminLayout({ children }) {
  const { superadmin, logoutSuperadmin } = useSuperadminAuth();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logoutSuperadmin();
    navigate('/superadmin/login', { replace: true });
  };

  return (
    <div className="sa-shell">
      <header className="sa-topbar">
        <div className="sa-topbar-left">
          <div className="sa-brand" onClick={() => navigate('/superadmin/dashboard')}>
            <span className="sa-brand-badge">
              <ShieldCheck size={18} />
            </span>
            <span>TicoMenu</span>
            <span className="sa-brand-tag">Superadmin</span>
          </div>

          <nav className="sa-nav">
            <NavLink
              to="/superadmin/dashboard"
              className={({ isActive }) => `sa-nav-link ${isActive ? 'active' : ''}`}
            >
              <LayoutDashboard size={16} />
              <span>Dashboard</span>
            </NavLink>
            <NavLink
              to="/superadmin/tenants"
              className={({ isActive }) => `sa-nav-link ${isActive ? 'active' : ''}`}
            >
              <Building2 size={16} />
              <span>Tenants</span>
            </NavLink>
          </nav>
        </div>

        <div className="sa-topbar-right">
          {superadmin?.email && (
            <div className="sa-user-chip">
              <User size={14} />
              <span>{superadmin.email}</span>
            </div>
          )}
          <button type="button" className="sa-btn sa-btn-danger sa-btn-sm" onClick={handleLogout}>
            <LogOut size={15} />
            <span>Cerrar Sesión</span>
          </button>
        </div>
      </header>

      <main className="sa-main">{children}</main>
    </div>
  );
}
