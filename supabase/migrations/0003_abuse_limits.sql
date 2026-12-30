-- SloopHub — Fase 4: cupo de almacenamiento y rate limit compartido
-- Idempotente. Válido en el SQL Editor de Supabase y en PGlite.

/* --------------------- canciones: bytes almacenados ---------------------- */

ALTER TABLE public.songs ADD COLUMN IF NOT EXISTS storage_bytes bigint NOT NULL DEFAULT 0;

UPDATE public.songs
   SET storage_bytes = COALESCE(file_bytes, 0)
 WHERE storage_bytes = 0;

ALTER TABLE public.songs ALTER COLUMN storage_bytes SET DEFAULT 0;
ALTER TABLE public.songs ALTER COLUMN storage_bytes SET NOT NULL;

/* --------------------- rate limit compartido (server) -------------------- */

CREATE TABLE IF NOT EXISTS public.rate_limits (
  key text PRIMARY KEY,
  count integer NOT NULL,
  reset_at bigint NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_rate_limits_reset_at ON public.rate_limits (reset_at);

/* RLS sin políticas: solo el servidor accede a esta tabla. */
ALTER TABLE public.rate_limits ENABLE ROW LEVEL SECURITY;
