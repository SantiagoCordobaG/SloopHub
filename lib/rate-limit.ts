/**
 * Rate limit compartido en Postgres (tabla `public.rate_limits`): ventana
 * fija con upsert atómico y reloj inyectable para tests. Sin estado en
 * memoria: varias instancias contra la misma BD comparten el contador.
 */
import type { Db } from './db';

export interface RateLimiterOptions {
  /** Máximo de intentos permitidos por ventana. */
  limit: number;
  /** Duración de la ventana en milisegundos. */
  windowMs: number;
  /** Reloj inyectable para tests (por defecto `Date.now`). */
  now?: () => number;
}

export interface RateLimitResult {
  allowed: boolean;
  retryAfterSec: number;
}

export interface RateLimiter {
  check(key: string): Promise<RateLimitResult>;
}

export function createDbRateLimiter(db: Db, options: RateLimiterOptions): RateLimiter {
  const { limit, windowMs } = options;
  if (!Number.isInteger(limit) || limit < 1) {
    throw new Error('createDbRateLimiter: `limit` debe ser un entero positivo');
  }
  if (!Number.isFinite(windowMs) || windowMs <= 0) {
    throw new Error('createDbRateLimiter: `windowMs` debe ser positivo');
  }
  const now = options.now ?? (() => Date.now());

  return {
    async check(key: string): Promise<RateLimitResult> {
      const current = now();
      const row = await db.one<{ count: number; reset_at: number | string }>(
        `INSERT INTO public.rate_limits AS rl (key, count, reset_at)
         VALUES ($1, 1, $2)
         ON CONFLICT (key) DO UPDATE SET
           count = CASE WHEN rl.reset_at <= $3 THEN 1 ELSE rl.count + 1 END,
           reset_at = CASE WHEN rl.reset_at <= $3 THEN $2 ELSE rl.reset_at END
         RETURNING rl.count, rl.reset_at`,
        [key, current + windowMs, current],
      );
      // Limpieza de claves expiradas (índice por reset_at).
      await db.query('DELETE FROM public.rate_limits WHERE reset_at <= $1', [current]);

      const count = Number(row?.count ?? 0);
      const resetAt = Number(row?.reset_at ?? current + windowMs);
      if (count > limit) {
        return {
          allowed: false,
          retryAfterSec: Math.max(1, Math.ceil((resetAt - current) / 1000)),
        };
      }
      return { allowed: true, retryAfterSec: 0 };
    },
  };
}
