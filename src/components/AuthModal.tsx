import { useEffect, useId, useState, type FormEvent } from 'react';
import { errorMessage } from '../api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import Modal from './Modal';
import { Icon } from './ui';

export default function AuthModal() {
  const { authOpen, authMode, setAuthMode, closeAuth, login, register } = useAuth();
  const { toast } = useToast();
  const uid = useId();
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (authOpen) {
      setError(null);
      setPassword('');
      setConfirm('');
    }
  }, [authOpen, authMode]);

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    const cleanUser = username.trim().toLowerCase();
    if (!cleanUser) {
      setError('El usuario es obligatorio.');
      return;
    }
    if (!password) {
      setError('La contraseña es obligatoria.');
      return;
    }
    if (authMode === 'register') {
      if (!/^[a-z0-9_]{3,24}$/.test(cleanUser)) {
        setError('El usuario debe tener 3–24 caracteres y solo letras minúsculas, números o _.');
        return;
      }
      if (!displayName.trim()) {
        setError('El nombre visible es obligatorio.');
        return;
      }
      if (password.length < 8) {
        setError('La contraseña debe tener al menos 8 caracteres.');
        return;
      }
      if (password !== confirm) {
        setError('Las contraseñas no coinciden.');
        return;
      }
    }
    setSubmitting(true);
    try {
      if (authMode === 'login') {
        await login(cleanUser, password);
        toast('Sesión iniciada. ¡Bienvenido de vuelta!', 'success');
      } else {
        await register(cleanUser, displayName.trim(), password);
        toast(`Cuenta creada. Hola, ${displayName.trim()}.`, 'success');
      }
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal open={authOpen} onClose={closeAuth} title={authMode === 'login' ? 'Entrar' : 'Crear cuenta'}>
      <div className="auth-tabs" role="tablist" aria-label="Acceso">
        <button
          type="button"
          role="tab"
          aria-selected={authMode === 'login'}
          className={`auth-tab ${authMode === 'login' ? 'is-active' : ''}`}
          onClick={() => setAuthMode('login')}
        >
          ENTRAR
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={authMode === 'register'}
          className={`auth-tab ${authMode === 'register' ? 'is-active' : ''}`}
          onClick={() => setAuthMode('register')}
        >
          CREAR CUENTA
        </button>
      </div>
      <form className="form" onSubmit={onSubmit} noValidate>
        <div className="field">
          <label htmlFor={`${uid}-user`}>Usuario</label>
          <input
            id={`${uid}-user`}
            name="username"
            type="text"
            autoComplete="username"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder={authMode === 'register' ? 'tu_usuario' : 'santi_c'}
            aria-describedby={error ? `${uid}-error` : undefined}
            data-autofocus
          />
          {authMode === 'register' && <p className="field__hint">3–24 caracteres: a–z, 0–9 y _</p>}
        </div>
        {authMode === 'register' && (
          <div className="field">
            <label htmlFor={`${uid}-display`}>Nombre visible</label>
            <input
              id={`${uid}-display`}
              name="displayName"
              type="text"
              autoComplete="name"
              maxLength={40}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Cómo te verá la comunidad"
            />
          </div>
        )}
        <div className="field">
          <label htmlFor={`${uid}-pass`}>Contraseña</label>
          <input
            id={`${uid}-pass`}
            name="password"
            type="password"
            autoComplete={authMode === 'login' ? 'current-password' : 'new-password'}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            aria-describedby={error ? `${uid}-error` : undefined}
          />
          {authMode === 'register' && <p className="field__hint">Mínimo 8 caracteres.</p>}
        </div>
        {authMode === 'register' && (
          <div className="field">
            <label htmlFor={`${uid}-confirm`}>Repite la contraseña</label>
            <input
              id={`${uid}-confirm`}
              name="confirm"
              type="password"
              autoComplete="new-password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              aria-describedby={error ? `${uid}-error` : undefined}
            />
          </div>
        )}
        {error && (
          <p className="form-error" id={`${uid}-error`} role="alert">
            <Icon name="warning" size={16} /> {error}
          </p>
        )}
        <button type="submit" className="btn btn--primary btn--block" disabled={submitting}>
          {submitting ? 'Un momento…' : authMode === 'login' ? 'ENTRAR' : 'CREAR CUENTA'}
        </button>
        {authMode === 'login' && (
          <p className="form-note">
            Cuenta demo: <code>santi_c</code> / <code>sloophub-demo</code>
          </p>
        )}
      </form>
    </Modal>
  );
}
