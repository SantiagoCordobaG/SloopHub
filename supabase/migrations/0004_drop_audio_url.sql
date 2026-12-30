DO $$
DECLARE
  bad bigint;
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'songs' AND column_name = 'audio_url'
  ) THEN
    EXECUTE 'SELECT count(*) FROM public.songs WHERE audio_url IS NOT NULL' INTO bad;
    IF bad > 0 THEN
      RAISE EXCEPTION 'public.songs.audio_url contiene valores; migra o borra esos datos antes de eliminar la columna';
    END IF;
  END IF;
END $$;
DROP INDEX IF EXISTS public.idx_songs_audio;
ALTER TABLE public.songs DROP COLUMN IF EXISTS audio_url;
