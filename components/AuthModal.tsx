'use client';

import { useEffect, useId, useState, type FormEvent, type KeyboardEvent } from 'react';
import type { AuthMode, AuthResult, LoginInput, RegisterInput } from '@/context/AuthContext';
import Modal from './Modal';
import TurnstileWidget from './TurnstileWidget';
import { Icon } from './ui';

interface AuthModalProps {
  open: boolean;
  mode: AuthMode;
  onModeChange: (mode: AuthMode) => void;
  onClose: () => void;
  login: (input: LoginInput) => Promise<AuthResult>;
  register: (input: RegisterInput) => Promise<AuthResult>;
}

const USERNAME_RE = /^[a-z0-9_]{3,24}$/;
const TURNSTILE_SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY?.trim() ?? '';

export default function AuthModal({
  open,
  mode,
  onModeChange,
  onClose,
  login,
  register,
}: AuthModalProps) {
  const uid = useId();
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    setError(null);
    setPassword('');
    setTurnstileToken(null);
    setAttempt((n) => n + 1);
  }, [mode, open]);

  const errorId = `${uid}-error`;
  const tabPanelId = `${uid}-panel`;
  const loginTabId = `${uid}-tab-login`;
  const registerTabId = `${uid}-tab-register`;

  const changeMode = (next: AuthMode) => {
    setError(null);
    onModeChange(next);
  };

  const onTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
    event.preventDefault();
    const next: AuthMode = mode === 'login' ? 'register' : 'login';
    setError(null);
    onModeChange(next);
    window.setTimeout(() => {
      document.getElementById(next === 'login' ? loginTabId : registerTabId)?.focus();
    }, 0);
  };

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting) return;
    setError(null);
    const cleanUser = username.trim().toLowerCase();
    const cleanDisplayName = displayName.trim();
    if (!cleanUser) {
      setError('El usuario es obligatorio.');
      return;
    }
    if (!password) {
      setError('La contraseña es obligatoria.');
      return;
    }
    if (TURNSTILE_SITE_KEY && !turnstileToken) {
      setError('Completa la verificación anti-bots.');
      return;
    }
    if (mode === 'register') {
      if (!USERNAME_RE.test(cleanUser)) {
        setError('El usuario debe tener 3–24 caracteres y solo letras minúsculas, números o _.');
        return;
      }
      if (cleanDisplayName.length < 1 || cleanDisplayName.length > 40) {
        setError('El nombre visible debe tener entre 1 y 40 caracteres.');
        return;
      }
      if (password.length < 8) {
        setError('La contraseña debe tener al menos 8 caracteres.');
        return;
      }
    }
    setSubmitting(true);
    try {
      const token = turnstileToken ?? undefined;
      const result =
        mode === 'login'
          ? await login({ username: cleanUser, password, turnstileToken: token })
          : await register({
              username: cleanUser,
              displayName: cleanDisplayName,
              password,
              turnstileToken: token,
            });
      if (!result.ok) {
        setError(result.error);
        setTurnstileToken(null);
        setAttempt((n) => n + 1);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const describedBy = (extra?: string) =>
    [extra, error ? errorId : undefined].filter(Boolean).join(' ') || undefined;

  const isLogin = mode === 'login';

  return (
    <Modal open={open} onClose={onClose} title="Acceso a SloopHub" titleId="auth-title">
      <p className="modal__lead">
        {isLogin
          ? 'Entra con tu cuenta para subir canciones y participar en la comunidad.'
          : 'Crea una cuenta para publicar tus proyectos .sloopsong en SloopHub.'}
      </p>

      <div className="auth-tabs" role="tablist" aria-label="Acceso a SloopHub">
        <button
          type="button"
          role="tab"
          id={loginTabId}
          className={`auth-tab ${isLogin ? 'is-active' : ''}`}
          aria-selected={isLogin}
          aria-controls={tabPanelId}
          tabIndex={isLogin ? 0 : -1}
          onClick={() => changeMode('login')}
          onKeyDown={onTabKeyDown}
        >
          ENTRAR
        </button>
        <button
          type="button"
          role="tab"
          id={registerTabId}
          className={`auth-tab ${!isLogin ? 'is-active' : ''}`}
          aria-selected={!isLogin}
          aria-controls={tabPanelId}
          tabIndex={!isLogin ? 0 : -1}
          onClick={() => changeMode('register')}
          onKeyDown={onTabKeyDown}
        >
          CREAR CUENTA
        </button>
      </div>

      <div role="tabpanel" id={tabPanelId} aria-labelledby={isLogin ? loginTabId : registerTabId}>
        <form className="form" onSubmit={onSubmit} noValidate>
          <div className="field">
            <label htmlFor={`${uid}-user`}>Usuario</label>
            <input
              id={`${uid}-user`}
              name="username"
              type="text"
              autoComplete="username"
              required
              maxLength={24}
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              placeholder={isLogin ? 'tu_usuario' : 'tu_usuario'}
              aria-describedby={describedBy(isLogin ? undefined : `${uid}-user-hint`)}
              data-autofocus
            />
            {!isLogin && (
              <p className="field__hint" id={`${uid}-user-hint`}>
                3–24 caracteres: a–z, 0–9 y _
              </p>
            )}
          </div>

          {!isLogin && (
            <div className="field">
              <label htmlFor={`${uid}-display`}>Nombre visible</label>
              <input
                id={`${uid}-display`}
                name="displayName"
                type="text"
                autoComplete="name"
                required
                maxLength={40}
                value={displayName}
                onChange={(event) => setDisplayName(event.target.value)}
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
              autoComplete={isLogin ? 'current-password' : 'new-password'}
              required
              minLength={isLogin ? undefined : 8}
              maxLength={200}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              aria-describedby={describedBy(isLogin ? undefined : `${uid}-pass-hint`)}
            />
            {!isLogin && (
              <p className="field__hint" id={`${uid}-pass-hint`}>
                Mínimo 8 caracteres.
              </p>
            )}
          </div>

          <TurnstileWidget key={attempt} action={mode} onToken={setTurnstileToken} />

          {error && (
            <p className="form-error" id={errorId} role="alert">
              <Icon name="warning" size={16} /> <span>{error}</span>
            </p>
          )}

          <button
            type="submit"
            className="btn btn--primary btn--block"
            disabled={submitting}
            aria-busy={submitting}
          >
            {submitting
              ? isLogin
                ? 'Entrando…'
                : 'Creando cuenta…'
              : isLogin
                ? 'ENTRAR'
                : 'CREAR CUENTA'}
          </button>
        </form>
      </div>
    </Modal>
  );
}
