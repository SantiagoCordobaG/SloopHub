'use client';

import { useRouter } from 'next/navigation';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import AuthModal from '@/components/AuthModal';
import { useToast } from './ToastContext';

export type AuthMode = 'login' | 'register';

export type AuthStatus = 'loading' | 'authenticated' | 'anonymous';

export interface AuthUser {
  id: string;
  username: string;
  displayName: string;
  avatarSeed: string;
  bio: string;
  createdAt: string;
}

export type AuthResult = { ok: true } | { ok: false; error: string };

export interface LoginInput {
  username: string;
  password: string;
  turnstileToken?: string;
}

export interface RegisterInput {
  username: string;
  displayName: string;
  password: string;
  turnstileToken?: string;
}

interface AuthContextValue {
  user: AuthUser | null;
  status: AuthStatus;
  openAuth: (mode?: AuthMode) => void;
  closeAuth: () => void;
  login: (input: LoginInput) => Promise<AuthResult>;
  register: (input: RegisterInput) => Promise<AuthResult>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const NETWORK_ERROR = 'No se pudo conectar con el servidor';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isAuthUser(value: unknown): value is AuthUser {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.username === 'string' &&
    typeof value.displayName === 'string' &&
    typeof value.avatarSeed === 'string' &&
    typeof value.bio === 'string' &&
    typeof value.createdAt === 'string'
  );
}

async function readJson(response: Response): Promise<unknown> {
  try {
    return (await response.json()) as unknown;
  } catch {
    return null;
  }
}

function errorMessage(data: unknown, fallback: string): string {
  if (isRecord(data) && typeof data.error === 'string' && data.error.trim() !== '') {
    return data.error;
  }
  return fallback;
}

async function postJson(
  url: string,
  body: Record<string, string>,
): Promise<{ ok: true; user: AuthUser } | { ok: false; error: string }> {
  let response: Response;
  try {
    response = await fetch(url, {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  } catch {
    return { ok: false, error: NETWORK_ERROR };
  }
  const data = await readJson(response);
  if (!response.ok) {
    return { ok: false, error: errorMessage(data, 'No se pudo completar la operación') };
  }
  const user = isRecord(data) ? data.user : null;
  if (!isAuthUser(user)) {
    return { ok: false, error: 'Respuesta inesperada del servidor' };
  }
  return { ok: true, user };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const { toast } = useToast();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [status, setStatus] = useState<AuthStatus>('loading');
  const [mode, setMode] = useState<AuthMode | null>(null);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const response = await fetch('/api/auth/me', {
          credentials: 'same-origin',
          cache: 'no-store',
        });
        if (!response.ok) throw new Error('me failed');
        const data = (await response.json()) as unknown;
        if (cancelled) return;
        const candidate = isRecord(data) ? data.user : null;
        if (isAuthUser(candidate)) {
          setUser(candidate);
          setStatus('authenticated');
        } else {
          setUser(null);
          setStatus('anonymous');
        }
      } catch {
        if (cancelled) return;
        setUser(null);
        setStatus('anonymous');
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  const openAuth = useCallback((nextMode: AuthMode = 'login') => {
    setMode(nextMode);
  }, []);

  const closeAuth = useCallback(() => {
    setMode(null);
  }, []);

  const login = useCallback(
    async (input: LoginInput): Promise<AuthResult> => {
      const body: Record<string, string> = {
        username: input.username,
        password: input.password,
      };
      if (input.turnstileToken) body.turnstileToken = input.turnstileToken;
      const result = await postJson('/api/auth/login', body);
      if (!result.ok) return result;
      setUser(result.user);
      setStatus('authenticated');
      setMode(null);
      toast(`Sesión iniciada. ¡Bienvenido de vuelta, ${result.user.displayName}!`, 'success');
      router.refresh();
      return { ok: true };
    },
    [router, toast],
  );

  const register = useCallback(
    async (input: RegisterInput): Promise<AuthResult> => {
      const body: Record<string, string> = {
        username: input.username,
        displayName: input.displayName,
        password: input.password,
      };
      if (input.turnstileToken) body.turnstileToken = input.turnstileToken;
      const result = await postJson('/api/auth/register', body);
      if (!result.ok) return result;
      setUser(result.user);
      setStatus('authenticated');
      setMode(null);
      toast(`Cuenta creada. Hola, ${result.user.displayName}.`, 'success');
      router.refresh();
      return { ok: true };
    },
    [router, toast],
  );

  const logout = useCallback(async () => {
    try {
      await fetch('/api/auth/logout', { method: 'POST', credentials: 'same-origin' });
    } catch {
      // Aunque falle la red, se limpia la sesión local.
    }
    setUser(null);
    setStatus('anonymous');
    toast('Sesión cerrada.', 'info');
    router.refresh();
  }, [router, toast]);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      status,
      openAuth,
      closeAuth,
      login,
      register,
      logout,
    }),
    [user, status, openAuth, closeAuth, login, register, logout],
  );

  return (
    <AuthContext.Provider value={value}>
      {children}
      <AuthModal
        open={mode !== null}
        mode={mode ?? 'login'}
        onModeChange={setMode}
        onClose={closeAuth}
        login={login}
        register={register}
      />
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth debe usarse dentro de AuthProvider');
  return ctx;
}
