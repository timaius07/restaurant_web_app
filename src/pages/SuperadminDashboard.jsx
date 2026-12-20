import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useSuperadminAuth } from '../context/SuperadminAuthContext';
import superadminApi from '../services/superadminApiService';
import SuperadminLayout from '../components/layout/SuperadminLayout';
import { Building2, CheckCircle2, Clock, AlertTriangle, Plus, ArrowRight } from 'lucide-react';

export default function SuperadminDashboard() {
  const { superadmin, loading } = useSuperadminAuth();
  const [stats, setStats] = useState(null);
  const navigate = useNavigate();

  useEffect(() => {
    if (loading) return;
    if (!superadmin) {
      navigate('/superadmin/login', { replace: true });
      return;
    }

    superadminApi.getStats().then((data) => {
      if (data && !data.error) {
        setStats(data);
      }
    }).catch(() => {});
  }, [superadmin, loading, navigate]);

  if (loading || !superadmin) {
    return (
      <div className="sa-shell">
        <div className="sa-loading">
          <div className="sa-spinner" />
          <span>Cargando panel...</span>
        </div>
      </div>
    );
  }

  return (
    <SuperadminLayout>
      <div className="sa-page-header">
        <div>
          <h1 className="sa-page-title">Dashboard General</h1>
          <p className="sa-page-subtitle">Resumen de comercios registrados y vigencia de licencias</p>
        </div>
        <div className="sa-actions">
          <button type="button" className="sa-btn sa-btn-secondary" onClick={() => navigate('/superadmin/tenants')}>
            <span>Ver Tenants</span>
            <ArrowRight size={16} />
          </button>
          <button type="button" className="sa-btn sa-btn-primary" onClick={() => navigate('/superadmin/tenants/new')}>
            <Plus size={16} />
            <span>Nuevo Tenant</span>
          </button>
        </div>
      </div>

      {stats && (
        <div className="sa-kpi-grid">
          <div className="sa-kpi-card clickable" onClick={() => navigate('/superadmin/tenants')}>
            <div className="sa-kpi-icon info">
              <Building2 size={24} />
            </div>
            <div>
              <div className="sa-kpi-value">{stats.totalTenants}</div>
              <div className="sa-kpi-label">Total Tenants</div>
            </div>
          </div>

          <div className="sa-kpi-card clickable" onClick={() => navigate('/superadmin/tenants?filter=activos')}>
            <div className="sa-kpi-icon success">
              <CheckCircle2 size={24} />
            </div>
            <div>
              <div className="sa-kpi-value">{stats.activeTenants}</div>
              <div className="sa-kpi-label">Activos</div>
            </div>
          </div>

          <div className="sa-kpi-card clickable" onClick={() => navigate('/superadmin/tenants?filter=por_vencer')}>
            <div className="sa-kpi-icon warning">
              <Clock size={24} />
            </div>
            <div>
              <div className="sa-kpi-value">{stats.expiringSoon}</div>
              <div className="sa-kpi-label">Vencen en 30 días</div>
            </div>
          </div>

          <div className="sa-kpi-card clickable" onClick={() => navigate('/superadmin/tenants?filter=vencidos')}>
            <div className="sa-kpi-icon danger">
              <AlertTriangle size={24} />
            </div>
            <div>
              <div className="sa-kpi-value">{stats.expired}</div>
              <div className="sa-kpi-label">Licencias vencidas</div>
            </div>
          </div>
        </div>
      )}

      <div className="sa-card">
        <h2 style={{ margin: '0 0 8px', fontSize: '18px' }}>Acciones Rápidas</h2>
        <p style={{ margin: '0 0 18px', fontSize: '14px', color: 'var(--text-secondary)' }}>
          Administra comercios, usuarios administradores de cada soda y fechas de expiración.
        </p>
        <div className="sa-actions" style={{ flexWrap: 'wrap' }}>
          <button type="button" className="sa-btn sa-btn-primary" onClick={() => navigate('/superadmin/tenants')}>
            <Building2 size={16} />
            <span>Gestionar Tenants</span>
          </button>
          <button type="button" className="sa-btn sa-btn-secondary" onClick={() => navigate('/superadmin/tenants/new')}>
            <Plus size={16} />
            <span>Registrar Nuevo Comercio</span>
          </button>
        </div>
      </div>
    </SuperadminLayout>
  );
}
