import { useEffect, useState, useMemo } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useSuperadminAuth } from '../context/SuperadminAuthContext';
import superadminApi from '../services/superadminApiService';
import SuperadminLayout from '../components/layout/SuperadminLayout';
import toast from 'react-hot-toast';
import { Plus, Edit2, Power, PowerOff, Search, Calendar, Clock, AlertTriangle, CheckCircle2 } from 'lucide-react';

function formatDate(value) {
  if (!value) return 'N/A';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'N/A';
  return date.toLocaleDateString('es-CR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  });
}

function getLicenseStatus(licenseExpires) {
  if (!licenseExpires) {
    return { key: 'none', label: 'Sin vencimiento', badgeClass: 'neutral' };
  }
  const exp = new Date(licenseExpires);
  if (Number.isNaN(exp.getTime())) {
    return { key: 'none', label: 'Sin vencimiento', badgeClass: 'neutral' };
  }
  const now = new Date();
  const diffDays = Math.ceil((exp - now) / (1000 * 60 * 60 * 24));
  if (diffDays < 0) {
    return { key: 'vencidos', label: 'Vencida', badgeClass: 'danger' };
  }
  if (diffDays <= 30) {
    return {
      key: 'por_vencer',
      label: diffDays === 0 ? 'Vence hoy' : `Vence en ${diffDays}d`,
      badgeClass: 'warning'
    };
  }
  return { key: 'vigente', label: 'Vigente', badgeClass: 'success' };
}

export default function SuperadminTenants() {
  const { superadmin, loading } = useSuperadminAuth();
  const [tenants, setTenants] = useState([]);
  const [loadingList, setLoadingList] = useState(true);
  const [search, setSearch] = useState('');
  const [searchParams, setSearchParams] = useSearchParams();
  const initialFilter = searchParams.get('filter') || 'todos';
  const [filter, setFilter] = useState(initialFilter);
  const [togglingSlug, setTogglingSlug] = useState(null);
  const navigate = useNavigate();

  const loadTenants = async () => {
    try {
      const data = await superadminApi.getTenants();
      if (Array.isArray(data)) {
        setTenants(data);
      }
    } catch {
      toast.error('No se pudo cargar la lista de tenants');
    } finally {
      setLoadingList(false);
    }
  };

  useEffect(() => {
    if (loading) return;
    if (!superadmin) {
      navigate('/superadmin/login', { replace: true });
      return;
    }
    loadTenants();
  }, [superadmin, loading, navigate]);

  const handleFilterChange = (nextFilter) => {
    setFilter(nextFilter);
    if (nextFilter === 'todos') {
      setSearchParams({});
    } else {
      setSearchParams({ filter: nextFilter });
    }
  };

  const handleToggleActive = async (tenant) => {
    setTogglingSlug(tenant.slug);
    try {
      if (tenant.activo) {
        await superadminApi.disableTenant(tenant.slug);
        toast.success(`Tenant "${tenant.nombre}" deshabilitado`);
      } else {
        await superadminApi.enableTenant(tenant.slug);
        toast.success(`Tenant "${tenant.nombre}" habilitado`);
      }
      await loadTenants();
    } catch {
      toast.error('Error al actualizar estado del tenant');
    } finally {
      setTogglingSlug(null);
    }
  };

  const filteredTenants = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tenants.filter((t) => {
      const matchesQuery =
        !q ||
        t.nombre?.toLowerCase().includes(q) ||
        t.slug?.toLowerCase().includes(q) ||
        t.db_schema?.toLowerCase().includes(q);

      if (!matchesQuery) return false;

      if (filter === 'activos') return Boolean(t.activo);
      if (filter === 'inactivos') return !t.activo;
      if (filter === 'por_vencer') return getLicenseStatus(t.license_expires).key === 'por_vencer';
      if (filter === 'vencidos') return getLicenseStatus(t.license_expires).key === 'vencidos';
      return true;
    });
  }, [tenants, search, filter]);

  if (loading || !superadmin) {
    return (
      <div className="sa-shell">
        <div className="sa-loading">
          <div className="sa-spinner" />
          <span>Cargando...</span>
        </div>
      </div>
    );
  }

  return (
    <SuperadminLayout>
      <div className="sa-page-header">
        <div>
          <h1 className="sa-page-title">Gestión de Tenants</h1>
          <p className="sa-page-subtitle">
            {tenants.length} comercio{tenants.length !== 1 ? 's' : ''} registrado{tenants.length !== 1 ? 's' : ''} en la plataforma
          </p>
        </div>

        <button
          type="button"
          className="sa-btn sa-btn-primary"
          onClick={() => navigate('/superadmin/tenants/new')}
        >
          <Plus size={16} />
          <span>Nuevo Tenant</span>
        </button>
      </div>

      <div className="sa-card">
        <div className="sa-toolbar">
          <div className="sa-search-box">
            <Search size={16} className="sa-search-icon" />
            <input
              type="text"
              className="sa-input with-icon"
              placeholder="Buscar por nombre, slug o schema..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <div className="sa-filter-pills">
            {[
              { id: 'todos', label: 'Todos' },
              { id: 'activos', label: 'Activos' },
              { id: 'inactivos', label: 'Inactivos' },
              { id: 'por_vencer', label: 'Por vencer' },
              { id: 'vencidos', label: 'Vencidos' }
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                className={`sa-pill ${filter === item.id ? 'active' : ''}`}
                onClick={() => handleFilterChange(item.id)}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        {loadingList ? (
          <div className="sa-loading" style={{ minHeight: '220px' }}>
            <div className="sa-spinner" />
            <span>Cargando comercios...</span>
          </div>
        ) : (
          <div className="sa-table-wrap">
            <table className="sa-table">
              <thead>
                <tr>
                  <th>Comercio</th>
                  <th>Slug</th>
                  <th>DB Schema</th>
                  <th>Creado</th>
                  <th>Expira Licencia</th>
                  <th>Estado</th>
                  <th style={{ textAlign: 'right' }}>Acciones</th>
                </tr>
              </thead>
              <tbody>
                {filteredTenants.length === 0 ? (
                  <tr>
                    <td colSpan={7} style={{ textAlign: 'center', padding: '32px', color: 'var(--text-secondary)' }}>
                      No se encontraron tenants con los filtros aplicados.
                    </td>
                  </tr>
                ) : (
                  filteredTenants.map((tenant) => {
                    const lic = getLicenseStatus(tenant.license_expires);
                    return (
                      <tr key={tenant.slug}>
                        <td>
                          <div style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{tenant.nombre}</div>
                          <div style={{ fontSize: '12px', color: 'var(--text-secondary)', marginTop: 2 }}>
                            Flujo: {tenant.workflow_type || 'estandar'}
                          </div>
                        </td>
                        <td>
                          <span className="sa-mono">{tenant.slug}</span>
                        </td>
                        <td>
                          <span className="sa-mono">{tenant.db_schema}</span>
                        </td>
                        <td style={{ whiteSpace: 'nowrap', color: 'var(--text-secondary)' }}>
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                            <Calendar size={14} />
                            {formatDate(tenant.creado_en)}
                          </span>
                        </td>
                        <td style={{ whiteSpace: 'nowrap' }}>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                            <span style={{ fontSize: '13.5px', color: 'var(--text-primary)' }}>
                              {formatDate(tenant.license_expires)}
                            </span>
                            <span className={`sa-badge ${lic.badgeClass}`} style={{ width: 'fit-content', fontSize: '11px', padding: '2px 8px' }}>
                              {lic.key === 'vencidos' && <AlertTriangle size={11} />}
                              {lic.key === 'por_vencer' && <Clock size={11} />}
                              {lic.key === 'vigente' && <CheckCircle2 size={11} />}
                              {lic.label}
                            </span>
                          </div>
                        </td>
                        <td>
                          <span className={`sa-badge ${tenant.activo ? 'success' : 'danger'}`}>
                            {tenant.activo ? 'Activo' : 'Inactivo'}
                          </span>
                        </td>
                        <td style={{ textAlign: 'right' }}>
                          <div className="sa-actions" style={{ justifyContent: 'flex-end' }}>
                            <button
                              type="button"
                              className="sa-btn sa-btn-info sa-btn-sm"
                              title="Administrar tenant y usuarios"
                              onClick={() => navigate(`/superadmin/tenants/${tenant.slug}`)}
                            >
                              <Edit2 size={14} />
                              <span>Detalle</span>
                            </button>
                            <button
                              type="button"
                              disabled={togglingSlug === tenant.slug}
                              className={`sa-btn sa-btn-sm ${tenant.activo ? 'sa-btn-warning' : 'sa-btn-success'}`}
                              title={tenant.activo ? 'Deshabilitar tenant' : 'Habilitar tenant'}
                              onClick={() => handleToggleActive(tenant)}
                            >
                              {tenant.activo ? <PowerOff size={14} /> : <Power size={14} />}
                              <span>{tenant.activo ? 'Deshabilitar' : 'Habilitar'}</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </SuperadminLayout>
  );
}
