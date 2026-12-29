/**
 * Adaptador de almacenamiento R2-ready (solo servidor).
 *
 * Configuración por entorno:
 *   R2_ACCOUNT_ID, R2_BUCKET, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY,
 *   R2_PUBLIC_BASE_URL (base pública del bucket, sin barra final).
 *
 * En esta fase no se escribe en R2: solo se resuelven URLs públicas. Si R2 no
 * está configurado, `publicUrl()` devuelve una ruta root-relative servida por
 * `public/`. La subida (PutObject/presigned URL) se añadirá con la autenticación.
 */

export interface R2Config {
  accountId: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
  publicBaseUrl: string;
}

type Env = Record<string, string | undefined>;

function readEnv(env: Env, key: string): string {
  return (env[key] ?? '').trim();
}

/** Devuelve la configuración de R2 si están todas las variables necesarias. */
export function getR2Config(env: Env = process.env): R2Config | null {
  const accountId = readEnv(env, 'R2_ACCOUNT_ID');
  const bucket = readEnv(env, 'R2_BUCKET');
  const accessKeyId = readEnv(env, 'R2_ACCESS_KEY_ID');
  const secretAccessKey = readEnv(env, 'R2_SECRET_ACCESS_KEY');
  const publicBaseUrl = readEnv(env, 'R2_PUBLIC_BASE_URL');
  if (!accountId || !bucket || !accessKeyId || !secretAccessKey || !publicBaseUrl) {
    return null;
  }
  return { accountId, bucket, accessKeyId, secretAccessKey, publicBaseUrl };
}

export function isR2Configured(env: Env = process.env): boolean {
  return getR2Config(env) !== null;
}

function isAbsoluteUrl(key: string): boolean {
  return /^(?:https?:\/\/|data:|blob:)/i.test(key);
}

/**
 * URL pública de un objeto del bucket (`covers/x.webp`) o ruta local.
 * Las URLs absolutas y root-relative se devuelven tal cual.
 */
export function publicUrl(key: string, env: Env = process.env): string {
  const trimmed = key.trim();
  if (trimmed === '') return '';
  if (isAbsoluteUrl(trimmed)) return trimmed;

  const cleanKey = trimmed.replace(/^\.?\//, '');
  const config = getR2Config(env);
  if (config) {
    return `${config.publicBaseUrl.replace(/\/+$/, '')}/${cleanKey}`;
  }
  return `/${cleanKey}`;
}

/**
 * Contrato futuro de escritura (no implementado en esta fase).
 * Servirá para subir `.sloopsong`, portadas y vistas previas a R2 con
 * `@aws-sdk/client-s3` usando el endpoint
 * `https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com` y la configuración de
 * `getR2Config()`.
 */
export interface ObjectUpload {
  key: string;
  body: Uint8Array;
  contentType: string;
  cacheControl?: string;
}
