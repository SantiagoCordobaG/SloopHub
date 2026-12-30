/**
 * Cuotas de almacenamiento y canciones (por usuario y globales). Los valores
 * se leen del entorno; si faltan o no son enteros positivos, se usan los
 * predeterminados. La comprobación se hace antes de escribir objetos y de
 * nuevo dentro de la transacción del INSERT con un advisory lock.
 */
import type { Db } from './db';
import { HttpError } from './http';

export const QUOTA_EXCEEDED = 'QUOTA_EXCEEDED';
export const QUOTA_LOCK_KEY = 728191;
const MB = 1024 * 1024;

export interface QuotaConfig {
  maxSongsPerUser: number;
  maxStorageBytesPerUser: number;
  maxSongsTotal: number;
  maxStorageBytesTotal: number;
}

export const DEFAULT_QUOTA_CONFIG: QuotaConfig = {
  maxSongsPerUser: 50,
  maxStorageBytesPerUser: 500 * MB,
  maxSongsTotal: 1000,
  maxStorageBytesTotal: 8000 * MB,
};

type Env = Record<string, string | undefined>;

function positiveInt(env: Env, key: string, fallback: number): number {
  const raw = (env[key] ?? '').trim();
  if (!/^\d+$/.test(raw)) return fallback;
  const value = Number(raw);
  if (!Number.isSafeInteger(value) || value <= 0) return fallback;
  return value;
}

function positiveMb(env: Env, key: string, fallback: number): number {
  const mb = positiveInt(env, key, Math.round(fallback / MB));
  return mb * MB;
}

export function getQuotaConfig(env: Env = process.env): QuotaConfig {
  return {
    maxSongsPerUser: positiveInt(env, 'QUOTA_MAX_SONGS_PER_USER', DEFAULT_QUOTA_CONFIG.maxSongsPerUser),
    maxStorageBytesPerUser: positiveMb(
      env,
      'QUOTA_MAX_STORAGE_MB_PER_USER',
      DEFAULT_QUOTA_CONFIG.maxStorageBytesPerUser,
    ),
    maxSongsTotal: positiveInt(env, 'QUOTA_MAX_SONGS_TOTAL', DEFAULT_QUOTA_CONFIG.maxSongsTotal),
    maxStorageBytesTotal: positiveMb(
      env,
      'QUOTA_MAX_STORAGE_MB_TOTAL',
      DEFAULT_QUOTA_CONFIG.maxStorageBytesTotal,
    ),
  };
}

/** Mezcla la configuración del entorno con sobrescrituras (tests). */
export function resolveQuotaConfig(overrides?: Partial<QuotaConfig>, env: Env = process.env): QuotaConfig {
  const base = getQuotaConfig(env);
  if (!overrides) return base;
  return {
    maxSongsPerUser: overrides.maxSongsPerUser ?? base.maxSongsPerUser,
    maxStorageBytesPerUser: overrides.maxStorageBytesPerUser ?? base.maxStorageBytesPerUser,
    maxSongsTotal: overrides.maxSongsTotal ?? base.maxSongsTotal,
    maxStorageBytesTotal: overrides.maxStorageBytesTotal ?? base.maxStorageBytesTotal,
  };
}

function quotaError(message: string): HttpError {
  return new HttpError(403, message, QUOTA_EXCEEDED);
}

function formatMb(bytes: number): string {
  return `${Math.max(1, Math.round(bytes / MB))} MB`;
}

/**
 * Lanza `HttpError(403, ..., 'QUOTA_EXCEEDED')` si añadir `addBytes` a la
 * cuenta (`userId`) o al total supera alguna cuota.
 */
export async function assertQuotaAvailable(
  db: Db,
  userId: string,
  addBytes: number,
  config: QuotaConfig,
): Promise<void> {
  const userRow = await db.one<{ songs: number; bytes: number | string }>(
    `SELECT COUNT(*)::int AS songs, COALESCE(SUM(storage_bytes), 0)::bigint AS bytes
       FROM public.songs WHERE creator_id = $1`,
    [userId],
  );
  const globalRow = await db.one<{ songs: number; bytes: number | string }>(
    `SELECT COUNT(*)::int AS songs, COALESCE(SUM(storage_bytes), 0)::bigint AS bytes
       FROM public.songs`,
  );
  const userSongs = Number(userRow?.songs ?? 0);
  const userBytes = Number(userRow?.bytes ?? 0);
  const totalSongs = Number(globalRow?.songs ?? 0);
  const totalBytes = Number(globalRow?.bytes ?? 0);

  if (userSongs + 1 > config.maxSongsPerUser) {
    throw quotaError(
      `Has alcanzado el límite de ${config.maxSongsPerUser} canciones por cuenta.`,
    );
  }
  if (userBytes + addBytes > config.maxStorageBytesPerUser) {
    throw quotaError(
      `La subida supera el límite de almacenamiento de tu cuenta (${formatMb(config.maxStorageBytesPerUser)}).`,
    );
  }
  if (totalSongs + 1 > config.maxSongsTotal) {
    throw quotaError('Se alcanzó el límite global de canciones de SloopHub. Inténtalo más tarde.');
  }
  if (totalBytes + addBytes > config.maxStorageBytesTotal) {
    throw quotaError(
      `Se alcanzó el límite global de almacenamiento de SloopHub (${formatMb(config.maxStorageBytesTotal)}). Inténtalo más tarde.`,
    );
  }
}
