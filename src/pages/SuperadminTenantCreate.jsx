import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useSuperadminAuth } from '../context/SuperadminAuthContext';
import superadminApi from '../services/superadminApiService';
import SuperadminLayout from '../components/layout/SuperadminLayout';
import toast from 'react-hot-toast';
import { ArrowLeft, Save } from 'lucide-react';

function normalizeSlug(text) {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '')
    .slice(0, 40);
}

export default function SuperadminTenantCreate() {
  const { superadmin, loading } = useSuperadminAuth();
  const navigate = useNavigate();

  const [submitting, setSubmitting] = useState(false);
  const [slugEdited, setSlugEdited] = useState(false);
  const [schemaEdited, setSchemaEdited] = useState(false);
  const [formData, setFormData] = useState({
    nombre: '',
    slug: '',
    db_schema: '',
    workflow_type: 'estandar',
    license_expires: ''
  });

  useEffect(() => {
    if (loading) return;
    if (!superadmin) {
      navigate('/superadmin/login', { replace: true });
    }
  }, [superadmin, loading, navigate]);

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

  const handleNombreChange = (value) => {
    setFormData((prev) => {
      const nextSlug = slugEdited ? prev.slug : normalizeSlug(value);
      const nextSchema = schemaEdited ? prev.db_schema : (nextSlug ? `ticomenu_${nextSlug}` : '');
      return {
        ...prev,
        nombre: value,
        slug: nextSlug,
        db_schema: nextSchema
      };
    });
  };

  const handleSlugChange = (value) => {
    const cleanSlug = normalizeSlug(value);
    setSlugEdited(true);
    setFormData((prev) => ({
      ...prev,
      slug: cleanSlug,
      db_schema: schemaEdited ? prev.db_schema : (cleanSlug ? `ticomenu_${cleanSlug}` : '')
    }));
  };

  const handleSchemaChange = (value) => {
    setSchemaEdited(true);
    setFormData((prev) => ({
      ...prev,
      db_schema: value.replace(/[^a-zA-Z0-9_]/g, '')
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const nombre = formData.nombre.trim();
    const slug = formData.slug.trim();
    const db_schema = formData.db_schema.trim();

    if (!nombre || !slug || !db_schema) {
      toast.error('Nombre, slug y DB schema son requeridos');
      return;
    }

    setSubmitting(true);
    try {
      const res = await superadminApi.createTenant({
        nombre,
        slug,
        db_schema,
        workflow_type: formData.workflow_type,
        license_expires: formData.license_expires || null
      });

      if (res?.error) {
        toast.error(res.error);
        return;
      }

      toast.success('Tenant creado exitosamente');
      navigate(`/superadmin/tenants/${res.slug || slug}`);
    } catch {
      toast.error('Error al crear el tenant');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SuperadminLayout>
      <div style={{ maxWidth: '720px', margin: '0 auto' }}>
        <button
          type="button"
          className="sa-btn sa-btn-secondary sa-btn-sm"
          style={{ marginBottom: '20px' }}
          onClick={() => navigate('/superadmin/tenants')}
        >
          <ArrowLeft size={16} />
          <span>Volver a Tenants</span>
        </button>

        <div className="sa-page-header" style={{ marginBottom: '20px' }}>
          <div>
            <h1 className="sa-page-title">Nuevo Tenant</h1>
            <p className="sa-page-subtitle">Registra un nuevo comercio, su esquema de base de datos y vigencia</p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="sa-card" style={{ display: 'flex', flexDirection: 'column', gap: '16px', padding: '24px' }}>
          <div>
            <label className="sa-form-label">Nombre del comercio *</label>
            <input
              type="text"
              className="sa-input"
              value={formData.nombre}
              onChange={(e) => handleNombreChange(e.target.value)}
              placeholder="Ej: Soda La Tica"
              required
            />
          </div>

          <div>
            <label className="sa-form-label">Slug (identificador URL) *</label>
            <input
              type="text"
              className="sa-input"
              value={formData.slug}
              onChange={(e) => handleSlugChange(e.target.value)}
              placeholder="Ej: sodalatica"
              required
            />
          </div>

          <div>
            <label className="sa-form-label">DB Schema *</label>
            <input
              type="text"
              className="sa-input"
              value={formData.db_schema}
              onChange={(e) => handleSchemaChange(e.target.value)}
              placeholder="Ej: ticomenu_sodalatica"
              required
            />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '16px' }}>
            <div>
              <label className="sa-form-label">Tipo de flujo</label>
              <select
                className="sa-select"
                value={formData.workflow_type}
                onChange={(e) => setFormData((prev) => ({ ...prev, workflow_type: e.target.value }))}
              >
                <option value="estandar">Estándar</option>
                <option value="restaurante">Restaurante</option>
              </select>
            </div>

            <div>
              <label className="sa-form-label">Vencimiento de licencia (opcional)</label>
              <input
                type="date"
                className="sa-input"
                value={formData.license_expires}
                onChange={(e) => setFormData((prev) => ({ ...prev, license_expires: e.target.value }))}
              />
            </div>
          </div>

          <div className="sa-actions" style={{ justifyContent: 'flex-end', marginTop: '8px' }}>
            <button
              type="button"
              className="sa-btn sa-btn-secondary"
              onClick={() => navigate('/superadmin/tenants')}
              disabled={submitting}
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="sa-btn sa-btn-primary"
              disabled={submitting}
            >
              <Save size={16} />
              <span>{submitting ? 'Creando...' : 'Crear Tenant'}</span>
            </button>
          </div>
        </form>
      </div>
    </SuperadminLayout>
  );
}
