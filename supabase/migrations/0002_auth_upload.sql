-- SloopHub — Fase 3: credenciales, sesiones y huella de archivos
-- Idempotente. Válido en el SQL Editor de Supabase y en PGlite.
-- Las credenciales viven fuera de `profiles` y solo se acceden server-side.

/* ----------------------------- credenciales ------------------------------ */

CREATE TABLE IF NOT EXISTS public.user_credentials (
  user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  password_hash text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

/* -------------------------------- sesiones ------------------------------- */

CREATE TABLE IF NOT EXISTS public.sessions (
  token_hash text PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_sessions_user ON public.sessions (user_id);
CREATE INDEX IF NOT EXISTS idx_sessions_expires ON public.sessions (expires_at);

/* ------------------------- canciones: huella archivo --------------------- */

ALTER TABLE public.songs ADD COLUMN IF NOT EXISTS file_sha256 text;

/* -------------------- RLS sin políticas (solo servidor) ------------------ */

ALTER TABLE public.user_credentials ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sessions ENABLE ROW LEVEL SECURITY;
