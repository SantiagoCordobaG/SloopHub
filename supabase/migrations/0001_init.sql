-- SloopHub — esquema inicial de PostgreSQL (Supabase)
-- Fase 2: solo lectura pública. Sin autenticación ni políticas de escritura.
-- Válido en el SQL Editor de Supabase y en PGlite (Postgres en WASM).

/* ------------------------------- perfiles -------------------------------- */

CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  username text NOT NULL UNIQUE CHECK (username ~ '^[a-z0-9_]{3,24}$'),
  display_name text NOT NULL CHECK (char_length(display_name) BETWEEN 1 AND 40),
  avatar_seed text NOT NULL,
  bio text NOT NULL DEFAULT '' CHECK (char_length(bio) <= 500),
  created_at timestamptz NOT NULL DEFAULT now()
);

/* ------------------------------- canciones ------------------------------- */

CREATE TABLE IF NOT EXISTS public.songs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9][a-z0-9-]{0,59}$'),
  title text NOT NULL CHECK (char_length(title) BETWEEN 2 AND 80),
  creator_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  genre text NOT NULL CHECK (genre IN (
    'Techno', 'Trance', 'Synthwave', 'Lo-Fi', 'House', 'Ambient', 'Progressive', 'Electro'
  )),
  description text NOT NULL DEFAULT '' CHECK (char_length(description) <= 500),
  tags text[] NOT NULL DEFAULT '{}',
  bpm integer NOT NULL CHECK (bpm BETWEEN 40 AND 240),
  musical_key text NOT NULL,
  duration_sec double precision NOT NULL CHECK (duration_sec >= 0),
  firmware text NOT NULL,
  format_version integer NOT NULL CHECK (format_version >= 1),
  sections jsonb NOT NULL DEFAULT '[]'::jsonb,
  tracks jsonb NOT NULL DEFAULT '[]'::jsonb,
  pattern_length integer NOT NULL CHECK (pattern_length BETWEEN 1 AND 64),
  file_url text NOT NULL,
  file_bytes integer NOT NULL CHECK (file_bytes >= 0),
  file_crc bigint,
  cover_url text,
  audio_url text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_songs_creator ON public.songs (creator_id);
CREATE INDEX IF NOT EXISTS idx_songs_genre ON public.songs (genre);
CREATE INDEX IF NOT EXISTS idx_songs_bpm ON public.songs (bpm);
CREATE INDEX IF NOT EXISTS idx_songs_firmware ON public.songs (firmware);
CREATE INDEX IF NOT EXISTS idx_songs_created ON public.songs (created_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS idx_songs_audio ON public.songs (created_at DESC) WHERE audio_url IS NOT NULL;

/* --------------------------------- likes --------------------------------- */

CREATE TABLE IF NOT EXISTS public.likes (
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  song_id uuid NOT NULL REFERENCES public.songs(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, song_id)
);

CREATE INDEX IF NOT EXISTS idx_likes_song ON public.likes (song_id);
CREATE INDEX IF NOT EXISTS idx_likes_created ON public.likes (created_at DESC);

/* --------------------------------- listas -------------------------------- */

CREATE TABLE IF NOT EXISTS public.lists (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 40),
  description text NOT NULL DEFAULT '' CHECK (char_length(description) <= 300),
  is_public boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_lists_user ON public.lists (user_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_lists_public ON public.lists (updated_at DESC) WHERE is_public = true;

CREATE TABLE IF NOT EXISTS public.list_songs (
  list_id uuid NOT NULL REFERENCES public.lists(id) ON DELETE CASCADE,
  song_id uuid NOT NULL REFERENCES public.songs(id) ON DELETE CASCADE,
  added_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (list_id, song_id)
);

CREATE INDEX IF NOT EXISTS idx_list_songs_song ON public.list_songs (song_id);
CREATE INDEX IF NOT EXISTS idx_list_songs_added ON public.list_songs (list_id, added_at DESC);

/* --------------------- RLS: solo lectura pública (SELECT) ----------------- */
-- Sin políticas de INSERT/UPDATE/DELETE: las escrituras llegarán con Supabase Auth.

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.songs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.likes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lists ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.list_songs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS profiles_public_read ON public.profiles;
CREATE POLICY profiles_public_read ON public.profiles
  FOR SELECT USING (true);

DROP POLICY IF EXISTS songs_public_read ON public.songs;
CREATE POLICY songs_public_read ON public.songs
  FOR SELECT USING (true);

DROP POLICY IF EXISTS likes_public_read ON public.likes;
CREATE POLICY likes_public_read ON public.likes
  FOR SELECT USING (true);

DROP POLICY IF EXISTS lists_public_read ON public.lists;
CREATE POLICY lists_public_read ON public.lists
  FOR SELECT USING (is_public = true);

DROP POLICY IF EXISTS list_songs_public_read ON public.list_songs;
CREATE POLICY list_songs_public_read ON public.list_songs
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.lists l
      WHERE l.id = list_songs.list_id AND l.is_public = true
    )
  );
