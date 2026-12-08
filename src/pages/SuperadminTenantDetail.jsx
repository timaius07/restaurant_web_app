import { useEffect, useState, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useSuperadminAuth } from '../context/SuperadminAuthContext';
import superadminApi from '../services/superadminApiService';
import { sendPasswordRecoveryEmail } from '../services/supabaseTenantAuth';
import SuperadminLayout from '../components/layout/SuperadminLayout';
import toast from 'react-hot-toast';
import { ArrowLeft, Plus, X, Eye, EyeOff, KeyRound, Ban, Mail, Calendar, Clock } from 'lucide-react';

function generateSecurePassword(length = 14) {
  const charset = 'abcdefghijkmnopqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789!@#$%&*';
  const array = new Uint32Array(length);
  window.crypto.getRandomValues(array);
  return Array.from(array, (val) => charset[val % charset.length]).join('');
}

function formatDate(value) {
  if (!value) return 'N/A';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return 'N/A';
  return d.toLocaleDateString('es-CR', { day: '2-digit', month: 'short', year: 'numeric' });
}

export default function SuperadminTenantDetail() {
  const { superadmin, loading } = useSuperadminAuth();
  const { slug } = useParams();
  const navigate = useNavigate();
  const [tenant, setTenant] = useState(null);
  const [notFound, setNotFound] = useState(false);
  const [users, setUsers] = useState([]);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [creating, setCreating] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [formData, setFormData] = useState({
    email: '',
    password: '',
    nombre: '',
    role: 'tenant'
  });

  const loadUsers = useCallback(async () => {
    try {
      const data = await superadminApi.getTenantUsers(slug);
      if (Array.isArray(data)) {
        setUsers(data);
      }
    } catch {
      // Ignore transient errors
    }
  }, [slug]);

  useEffect(() => {
    if (loading) return;
    if (!superadmin) {
      navigate('/superadmin/login', { replace: true });
      return;
    }

    setNotFound(false);
    superadminApi.getTenant(slug).then((data) => {
      if (data && !data.error) {
        setTenant(data);
      } else {
        setNotFound(true);
      }
    }).catch(() => setNotFound(true));
    loadUsers();
  }, [superadmin, loading, slug, navigate, loadUsers]);

  const openCreateModal = () => {
    setFormData({
      email: '',
      password: '',
      nombre: tenant?.nombre || '',
      role: 'tenant'
    });
    setShowPassword(false);
    setShowCreateModal(true);
  };

  const closeCreateModal = () => {
    if (creating) return;
    setShowCreateModal(false);
  };

  const handleCreateUser = async (e) => {
    e.preventDefault();
    if (!formData.email.trim() || !formData.password) {
      toast.error('Email y contraseña son requeridos');
      return;
    }
    if (formData.password.length < 6) {
      toast.error('La contraseña debe tener al menos 6 caracteres');
      return;
    }

    setCreating(true);
    try {
      const res = await superadminApi.createTenantUser(slug, {
        email: formData.email.trim(),
        password: formData.password,
        nombre: formData.nombre.trim() || tenant.nombre,
        role: formData.role
      });

      if (res?.error) {
        toast.error(res.error);
        return;
      }

      toast.success('Usuario creado en Supabase exitosamente');
      setShowCreateModal(false);
      await loadUsers();
    } catch {
      toast.error('Error al crear usuario en Supabase');
    } finally {
      setCreating(false);
    }
  };

  const handleSendRecovery = async (user) => {
    const result = await sendPasswordRecoveryEmail(user.email);
    if (result.success) {
      toast.success(`Correo de recuperación enviado a ${user.email}`);
    } else {
      toast.error(result.error || 'No se pudo enviar el correo');
    }
  };

  const handleDisableUser = async (user) => {
    try {
      const res = await superadminApi.disableUser(slug, user.id);
      if (res?.error) {
        toast.error(res.error);
        return;
      }
      toast.success('Usuario deshabilitado');
      await loadUsers();
    } catch {
      toast.error('Error al deshabilitar usuario');
    }
  };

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

  if (notFound) {
    return (
      <SuperadminLayout>
        <button type="button" className="sa-btn sa-btn-secondary sa-btn-sm" onClick={() => navigate('/superadmin/tenants')}>
          <ArrowLeft size={16} />
          <span>Volver a Tenants</span>
        </button>
        <div className="sa-card" style={{ marginTop: 16 }}>
          <p style={{ margin: 0, color: 'var(--text-secondary)' }}>Tenant no encontrado.</p>
        </div>
      </SuperadminLayout>
    );
  }

  if (!tenant) {
    return (
      <SuperadminLayout>
        <div className="sa-loading">
          <div className="sa-spinner" />
          <span>Cargando detalle del tenant...</span>
        </div>
      </SuperadminLayout>
    );
  }

  return (
    <SuperadminLayout>
      <button
        type="button"
        className="sa-btn sa-btn-secondary sa-btn-sm"
        style={{ marginBottom: '20px' }}
        onClick={() => navigate('/superadmin/tenants')}
      >
        <ArrowLeft size={16} />
        <span>Volver a Tenants</span>
      </button>

      <div className="sa-page-header">
        <div>
          <h1 className="sa-page-title">{tenant.nombre}</h1>
          <p className="sa-page-subtitle">Detalle del comercio, vigencia de licencia y usuarios de Supabase</p>
        </div>
        <span className={`sa-badge ${tenant.activo ? 'success' : 'danger'}`} style={{ fontSize: '13px', padding: '6px 14px' }}>
          {tenant.activo ? 'Activo' : 'Inactivo'}
        </span>
      </div>

      <div className="sa-kpi-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))' }}>
        <div className="sa-card">
          <div style={{ fontSize: '12px', color: 'var(--text-secondary)', textTransform: 'uppercase', marginBottom: 6 }}>Slug</div>
          <span className="sa-mono">{tenant.slug}</span>
        </div>
        <div className="sa-card">
          <div style={{ fontSize: '12px', color: 'var(--text-secondary)', textTransform: 'uppercase', marginBottom: 6 }}>DB Schema</div>
          <span className="sa-mono">{tenant.db_schema}</span>
        </div>
        <div className="sa-card">
          <div style={{ fontSize: '12px', color: 'var(--text-secondary)', textTransform: 'uppercase', marginBottom: 6 }}>Creado</div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 600 }}>
            <Calendar size={16} color="var(--accent2)" />
            <span>{formatDate(tenant.creado_en)}</span>
          </div>
        </div>
        <div className="sa-card">
          <div style={{ fontSize: '12px', color: 'var(--text-secondary)', textTransform: 'uppercase', marginBottom: 6 }}>Expira Licencia</div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 600 }}>
            <Clock size={16} color="var(--accent)" />
            <span>{formatDate(tenant.license_expires)}</span>
          </div>
        </div>
      </div>

      <div className="sa-card">
        <div className="sa-toolbar">
          <h2 style={{ margin: 0, fontSize: '18px' }}>Usuarios ({users.length})</h2>
          <button type="button" className="sa-btn sa-btn-primary sa-btn-sm" onClick={openCreateModal}>
            <Plus size={16} />
            <span>Nuevo Usuario</span>
          </button>
        </div>

        <div className="sa-table-wrap">
          <table className="sa-table">
            <thead>
              <tr>
                <th>Email</th>
                <th>Nombre</th>
                <th>Rol</th>
                <th>Estado</th>
                <th style={{ textAlign: 'right' }}>Acciones</th>
              </tr>
            </thead>
            <tbody>
              {users.length === 0 ? (
                <tr>
                  <td colSpan={5} style={{ padding: '24px', textAlign: 'center', color: 'var(--text-secondary)' }}>
                    No hay usuarios registrados en Supabase para este tenant.
                  </td>
                </tr>
              ) : (
                users.map((user) => {
                  const isBanned = user.banned_until && new Date(user.banned_until) > new Date();
                  const nombre = user.user_metadata?.nombre || user.app_metadata?.nombre || 'N/A';
                  const role = user.user_metadata?.role || user.app_metadata?.role || 'N/A';

                  return (
                    <tr key={user.id}>
                      <td>{user.email}</td>
                      <td>{nombre}</td>
                      <td><span className="sa-badge info">{role}</span></td>
                      <td>
                        <span className={`sa-badge ${isBanned ? 'danger' : 'success'}`}>
                          {isBanned ? 'Deshabilitado' : 'Activo'}
                        </span>
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        <div className="sa-actions" style={{ justifyContent: 'flex-end' }}>
                          <button
                            type="button"
                            className="sa-btn sa-btn-info sa-btn-sm"
                            onClick={() => handleSendRecovery(user)}
                            title="Enviar correo para actualizar contraseña"
                          >
                            <Mail size={14} />
                            <span>Recuperar clave</span>
                          </button>
                          {!isBanned && (
                            <button
                              type="button"
                              className="sa-btn sa-btn-danger sa-btn-sm"
                              onClick={() => handleDisableUser(user)}
                              title="Deshabilitar usuario"
                            >
                              <Ban size={14} />
                              <span>Deshabilitar</span>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {showCreateModal && (
        <div
          onClick={closeCreateModal}
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0, 0, 0, 0.65)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '20px',
            zIndex: 1000
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="sa-card"
            style={{ width: '100%', maxWidth: '460px', padding: '24px' }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
              <h2 style={{ margin: 0, fontSize: '18px' }}>Nuevo Usuario en Supabase</h2>
              <button
                type="button"
                onClick={closeCreateModal}
                aria-label="Cerrar modal"
                style={{ background: 'transparent', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer', padding: '4px' }}
              >
                <X size={20} />
              </button>
            </div>

            <div style={{ marginBottom: '16px', padding: '10px 12px', borderRadius: '8px', border: '1px solid var(--border)', background: 'var(--bg-secondary)', fontSize: '13px', color: 'var(--text-secondary)' }}>
              <div><strong>Tenant Slug:</strong> {tenant.slug}</div>
              <div><strong>DB Schema:</strong> {tenant.db_schema}</div>
            </div>

            <form onSubmit={handleCreateUser} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div>
                <label className="sa-form-label">Email</label>
                <input
                  type="email"
                  autoComplete="off"
                  className="sa-input"
                  placeholder="usuario@correo.com"
                  value={formData.email}
                  onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                  required
                />
              </div>

              <div>
                <label className="sa-form-label">Nombre</label>
                <input
                  type="text"
                  className="sa-input"
                  placeholder={tenant.nombre}
                  value={formData.nombre}
                  onChange={(e) => setFormData({ ...formData, nombre: e.target.value })}
                  required
                />
              </div>

              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                  <label className="sa-form-label" style={{ marginBottom: 0 }}>Contraseña</label>
                  <button
                    type="button"
                    onClick={() => {
                      setFormData({ ...formData, password: generateSecurePassword() });
                      setShowPassword(true);
                    }}
                    style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', background: 'transparent', border: 'none', color: 'var(--accent)', cursor: 'pointer', fontSize: '12px' }}
                  >
                    <KeyRound size={14} /> Generar segura
                  </button>
                </div>
                <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    className="sa-input"
                    minLength={6}
                    placeholder="Mínimo 6 caracteres"
                    value={formData.password}
                    onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                    style={{ paddingRight: '38px' }}
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Ocultar contraseña' : 'Ver contraseña'}
                    style={{ position: 'absolute', right: '8px', background: 'transparent', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer', display: 'flex', alignItems: 'center' }}
                  >
                    {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </div>
              </div>

              <div>
                <label className="sa-form-label">Rol</label>
                <select
                  className="sa-select"
                  value={formData.role}
                  onChange={(e) => setFormData({ ...formData, role: e.target.value })}
                >
                  <option value="tenant">tenant</option>
                  <option value="admin">admin</option>
                </select>
              </div>

              <div className="sa-actions" style={{ justifyContent: 'flex-end', marginTop: '8px' }}>
                <button
                  type="button"
                  className="sa-btn sa-btn-secondary"
                  onClick={closeCreateModal}
                  disabled={creating}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="sa-btn sa-btn-primary"
                  disabled={creating}
                >
                  {creating ? 'Creando...' : 'Crear Usuario'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </SuperadminLayout>
  );
}
