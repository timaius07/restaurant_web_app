import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useSuperadminAuth } from '../context/SuperadminAuthContext';
import toast from 'react-hot-toast';
import { ShieldCheck, Lock, Mail } from 'lucide-react';
import '../styles/superadmin.css';

export default function SuperadminLogin() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const { superadmin, loading: authLoading, loginSuperadmin } = useSuperadminAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (!authLoading && superadmin) {
      navigate('/superadmin/dashboard', { replace: true });
    }
  }, [authLoading, superadmin, navigate]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      const result = await loginSuperadmin(email, password);

      if (result.ok) {
        toast.success('Bienvenido al panel Superadmin');
        navigate('/superadmin/dashboard', { replace: true });
      } else {
        toast.error(result.error || 'Error al iniciar sesión');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="sa-shell"
      style={{
        alignItems: 'center',
        justifyContent: 'center',
        padding: '24px',
        background: 'radial-gradient(circle at top right, rgba(20, 148, 164, 0.16), transparent 45%), var(--bg-primary)'
      }}
    >
      <div className="sa-card" style={{ maxWidth: 420, width: '100%', padding: '36px 32px' }}>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', marginBottom: '28px', textAlign: 'center' }}>
          <div className="sa-brand-badge" style={{ width: 52, height: 52, borderRadius: 14, marginBottom: 14 }}>
            <ShieldCheck size={26} />
          </div>
          <h1 style={{ margin: 0, fontSize: '22px', fontWeight: 700 }}>Panel Superadmin</h1>
          <p style={{ margin: '6px 0 0', fontSize: '13.5px', color: 'var(--text-secondary)' }}>
            Administración central de comercios y licencias
          </p>
        </div>

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div>
            <label className="sa-form-label">Correo electrónico</label>
            <div style={{ position: 'relative' }}>
              <Mail size={16} className="sa-search-icon" />
              <input
                type="email"
                autoComplete="email"
                className="sa-input with-icon"
                placeholder="admin@ticomenu.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>
          </div>

          <div>
            <label className="sa-form-label">Contraseña</label>
            <div style={{ position: 'relative' }}>
              <Lock size={16} className="sa-search-icon" />
              <input
                type="password"
                autoComplete="current-password"
                className="sa-input with-icon"
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="sa-btn sa-btn-primary"
            style={{ width: '100%', padding: '11px 16px', marginTop: '6px' }}
          >
            {loading ? 'Verificando acceso...' : 'Iniciar Sesión'}
          </button>
        </form>
      </div>
    </div>
  );
}
