/**
 * Rate limit en memoria por clave (p. ej. IP). Suficiente para desarrollo y
 * una sola instancia; el mapa se poda para no crecer sin control.
 */
export interface RateLimiterOptions {
  /** Máximo de intentos permitidos por ventana. */
  limit: number;
  /** Duración de la ventana en milisegundos. */
  windowMs: number;
  /** Reloj inyectable para tests (por defecto `Date.now`). */
  now?: () => number;
  /** Máximo de claves guardadas simultáneamente (por defecto 1000). */
  maxKeys?: number;
}

export interface RateLimitResult {
  allowed: boolean;
  retryAfterSec: number;
}

export interface RateLimiter {
  check(key: string): RateLimitResult;
}

interface Hit {
  count: number;
  resetAt: number;
}

export function createRateLimiter(options: RateLimiterOptions): RateLimiter {
  const { limit, windowMs } = options;
  if (!Number.isInteger(limit) || limit < 1) {
    throw new Error('createRateLimiter: `limit` debe ser un entero positivo');
  }
  if (!Number.isFinite(windowMs) || windowMs <= 0) {
    throw new Error('createRateLimiter: `windowMs` debe ser positivo');
  }
  const now = options.now ?? (() => Date.now());
  const maxKeys = options.maxKeys ?? 1000;
  const hits = new Map<string, Hit>();

  function prune(current: number): void {
    for (const [key, hit] of hits) {
      if (hit.resetAt <= current) hits.delete(key);
    }
    // Si aun así se supera el tope, se descartan las claves más antiguas.
    for (const key of hits.keys()) {
      if (hits.size < maxKeys) break;
      hits.delete(key);
    }
  }

  return {
    check(key: string): RateLimitResult {
      const current = now();
      let hit = hits.get(key);
      if (hit && hit.resetAt <= current) {
        hits.delete(key);
        hit = undefined;
      }
      if (!hit) {
        if (hits.size >= 64 || hits.size >= maxKeys) prune(current);
        hit = { count: 0, resetAt: current + windowMs };
        hits.set(key, hit);
      }
      if (hit.count >= limit) {
        const remainingMs = hit.resetAt - current;
        return {
          allowed: false,
          retryAfterSec: Math.max(1, Math.ceil(remainingMs / 1000)),
        };
      }
      hit.count += 1;
      return { allowed: true, retryAfterSec: 0 };
    },
  };
}
