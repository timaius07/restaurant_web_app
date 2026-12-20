import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Eye, EyeOff, Lock, CheckCircle2, AlertTriangle, ArrowLeft } from 'lucide-react';
import {
  initRecoverySessionFromUrl,
  updateRecoveredPassword
} from '../services/supabaseTenantAuth';

export default function ResetPassword() {
  const navigate = useNavigate();
  const [status, setStatus] = useState('validating'); // 'validating' | 'ready' | 'success' | 'error'
  const [errorMessage, setErrorMessage] = useState('');
  const [userInfo, setUserInfo] = useState(null);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let active = true;

    initRecoverySessionFromUrl().then((res) => {
      if (!active) return;
      if (res.ready && res.user) {
        setUserInfo(res.user);
        setStatus('ready');
      } else {
        setErrorMessage(res.error || 'El enlace de recuperación es inválido o ha expirado.');
        setStatus('error');
      }
    });

    return () => {
      active = false;
    };
  }, []);

  const getLoginTarget = () => {
    const role = userInfo?.app_metadata?.role || userInfo?.user_metadata?.role;
    if (role === 'superadmin') return '/superadmin/login';
    return '/';
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (newPassword.length < 6) {
      toast.error('La contraseña debe tener al menos 6 caracteres');
      return;
    }

    if (newPassword !== confirmPassword) {
      toast.error('Las contraseñas no coinciden');
      return;
    }

    setSubmitting(true);
    try {
      const result = await updateRecoveredPassword(newPassword);
      if (!result.success) {
        toast.error(result.error || 'No se pudo actualizar la contraseña');
        return;
      }

      toast.success('Contraseña actualizada exitosamente');
      setStatus('success');
    } finally {
      setSubmitting(false);
    }
  };

  const tenantName = userInfo?.user_metadata?.nombre || userInfo?.app_metadata?.nombre;
  const tenantSlug = userInfo?.user_metadata?.tenant_slug || userInfo?.app_metadata?.tenant_slug;

  return (
    <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '20px' }}>
      <div style={{ maxWidth: 440, width: '100%', padding: '36px', borderRadius: '10px', border: '1px solid var(--border)', background: 'var(--bg-card)' }}>
        {status === 'validating' && (
          <div style={{ textAlign: 'center', padding: '20px 0' }}>
            <Lock size={36} style={{ marginBottom: '14px', color: 'var(--accent)' }} />
            <h1 style={{ fontSize: '22px', marginBottom: '8px' }}>Verificando enlace...</h1>
            <p style={{ color: 'var(--text-secondary)', margin: 0 }}>
              Validando tu solicitud de recuperación de contraseña.
            </p>
          </div>
        )}

        {status === 'error' && (
          <div style={{ textAlign: 'center' }}>
            <AlertTriangle size={40} style={{ marginBottom: '14px', color: '#ef4444' }} />
            <h1 style={{ fontSize: '22px', marginBottom: '10px' }}>Enlace inválido o expirado</h1>
            <p style={{ color: 'var(--text-secondary)', marginBottom: '24px', lineHeight: 1.5 }}>
              {errorMessage}
            </p>
            <button
              type="button"
              onClick={() => navigate('/', { replace: true })}
              style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', padding: '10px 18px', background: 'var(--accent)', color: '#fff', border: 'none', borderRadius: '6px', cursor: 'pointer' }}
            >
              <ArrowLeft size={16} /> Ir al inicio
            </button>
          </div>
        )}

        {status === 'ready' && (
          <>
            <div style={{ textAlign: 'center', marginBottom: '24px' }}>
              <Lock size={32} style={{ marginBottom: '10px', color: 'var(--accent)' }} />
              <h1 style={{ fontSize: '22px', margin: '0 0 8px' }}>Restablecer Contraseña</h1>
              <p style={{ color: 'var(--text-secondary)', margin: 0, fontSize: '14px' }}>
                {userInfo?.email}
                {tenantName ? ` — ${tenantName}` : ''}
                {tenantSlug ? ` (${tenantSlug})` : ''}
              </p>
            </div>

            <form onSubmit={handleSubmit}>
              <div style={{ marginBottom: '16px' }}>
                <label style={{ display: 'block', marginBottom: '6px' }}>Nueva contraseña</label>
                <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    minLength={6}
                    placeholder="Mínimo 6 caracteres"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    style={{ width: '100%', padding: '10px 38px 10px 10px', borderRadius: '4px', border: '1px solid var(--border)', background: 'var(--bg-primary, transparent)', color: 'var(--text-primary)' }}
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

              <div style={{ marginBottom: '22px' }}>
                <label style={{ display: 'block', marginBottom: '6px' }}>Confirmar contraseña</label>
                <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                  <input
                    type={showConfirm ? 'text' : 'password'}
                    autoComplete="new-password"
                    minLength={6}
                    placeholder="Repite tu nueva contraseña"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    style={{ width: '100%', padding: '10px 38px 10px 10px', borderRadius: '4px', border: '1px solid var(--border)', background: 'var(--bg-primary, transparent)', color: 'var(--text-primary)' }}
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirm((prev) => !prev)}
                    aria-label={showConfirm ? 'Ocultar contraseña' : 'Ver contraseña'}
                    style={{ position: 'absolute', right: '8px', background: 'transparent', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer', display: 'flex', alignItems: 'center' }}
                  >
                    {showConfirm ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                style={{ width: '100%', padding: '12px', background: 'var(--accent)', color: 'white', border: 'none', borderRadius: '6px', cursor: submitting ? 'not-allowed' : 'pointer', fontWeight: 600 }}
              >
                {submitting ? 'Actualizando...' : 'Actualizar Contraseña'}
              </button>
            </form>
          </>
        )}

        {status === 'success' && (
          <div style={{ textAlign: 'center' }}>
            <CheckCircle2 size={44} style={{ marginBottom: '14px', color: '#22c55e' }} />
            <h1 style={{ fontSize: '22px', marginBottom: '10px' }}>Contraseña actualizada</h1>
            <p style={{ color: 'var(--text-secondary)', marginBottom: '24px', lineHeight: 1.5 }}>
              Tu nueva contraseña ya quedó guardada en Supabase. Ahora podés iniciar sesión con tus nuevas credenciales.
            </p>
            <button
              type="button"
              onClick={() => navigate(getLoginTarget(), { replace: true })}
              style={{ width: '100%', padding: '12px', background: 'var(--accent)', color: 'white', border: 'none', borderRadius: '6px', cursor: 'pointer', fontWeight: 600 }}
            >
              Ir a Iniciar Sesión
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
