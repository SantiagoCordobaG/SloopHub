/**
 * Descarga y decodifica el `.sloopsong` original de una canción desde
 * `GET /api/songs/[slug]/source`. Sin acceso al navegador al importar.
 */
import { parseSloopSong, type ParsedSloopSong } from '../sloopsong';

const cache = new Map<string, Promise<ParsedSloopSong>>();

/** Vacía la caché en memoria (tests). */
export function clearSloopSongCache(): void {
  cache.clear();
}

export function fetchSloopSong(slug: string, signal?: AbortSignal): Promise<ParsedSloopSong> {
  const key = slug;
  const cached = cache.get(key);
  if (cached) return cached;

  const promise = (async (): Promise<ParsedSloopSong> => {
    const res = await fetch(`/api/songs/${encodeURIComponent(slug)}/source`, {
      signal,
      cache: 'no-store',
    });
    if (!res.ok) {
      let message = `No se pudo cargar la canción (HTTP ${res.status})`;
      try {
        const body = (await res.json()) as { error?: unknown; code?: unknown };
        if (typeof body.error === 'string' && body.error.length > 0) message = body.error;
      } catch {
        // sin cuerpo JSON: se conserva el mensaje genérico
      }
      throw new Error(message);
    }
    const bytes = new Uint8Array(await res.arrayBuffer());
    return parseSloopSong(bytes);
  })();

  cache.set(key, promise);
  promise.catch(() => {
    // Un fallo (o una descarga abortada) no debe envenenar la caché.
    if (cache.get(key) === promise) cache.delete(key);
  });
  return promise;
}
