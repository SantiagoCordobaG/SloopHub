/**
 * Almacenamiento de objetos (solo servidor): adaptador local en `UPLOAD_DIR`
 * (o `data/uploads`) y adaptador Cloudflare R2 con `@aws-sdk/client-s3`
 * (carga diferida). Las claves tienen forma estricta `songs|covers|audio/...`
 * y nunca se derivan del nombre original de un archivo.
 */
import fs from 'node:fs/promises';
import path from 'node:path';

export interface R2Config {
  accountId: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
  publicBaseUrl: string;
}

type Env = Record<string, string | undefined>;

const OBJECT_KEY_RE =
  /^(songs|covers|audio)\/[a-z0-9][a-z0-9-]*\.(sloopsong|svg|png|jpg|jpeg|webp|mp3|ogg|wav|m4a)$/;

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

/** Valida que la clave sea una de las permitidas (sin `..` ni segmentos extra). */
export function isValidObjectKey(key: unknown): key is string {
  return typeof key === 'string' && OBJECT_KEY_RE.test(key);
}

/** Tipo MIME derivado de la extensión de la clave. */
export function contentTypeForKey(key: string): string {
  const ext = key.slice(key.lastIndexOf('.') + 1).toLowerCase();
  switch (ext) {
    case 'svg':
      return 'image/svg+xml';
    case 'png':
      return 'image/png';
    case 'jpg':
    case 'jpeg':
      return 'image/jpeg';
    case 'webp':
      return 'image/webp';
    case 'mp3':
      return 'audio/mpeg';
    case 'ogg':
      return 'audio/ogg';
    case 'wav':
      return 'audio/wav';
    case 'm4a':
      return 'audio/mp4';
    default:
      return 'application/octet-stream';
  }
}

/**
 * URL pública de un objeto (`covers/x.webp`) o ruta ya construida.
 * - Vacío → `''`.
 * - URLs absolutas (`http(s)://`, `data:`, `blob:`) y root-relative (`/...`)
 *   se devuelven tal cual.
 * - Clave relativa → base pública R2 si está configurado; si no, `/api/media/<key>`.
 */
export function publicUrl(key: string, env: Env = process.env): string {
  const trimmed = key.trim();
  if (trimmed === '') return '';
  if (isAbsoluteUrl(trimmed)) return trimmed;
  if (trimmed.startsWith('/')) return trimmed;

  const config = getR2Config(env);
  if (config) {
    return `${config.publicBaseUrl.replace(/\/+$/, '')}/${trimmed}`;
  }
  return `/api/media/${trimmed}`;
}

export interface ObjectStorage {
  kind: 'local' | 'r2';
  put(key: string, bytes: Uint8Array, contentType: string): Promise<void>;
  get(key: string): Promise<{ bytes: Uint8Array; contentType: string } | null>;
  delete(key: string): Promise<void>;
}

function isEnoent(err: unknown): boolean {
  return (
    typeof err === 'object' &&
    err !== null &&
    'code' in err &&
    (err as { code?: unknown }).code === 'ENOENT'
  );
}

/** Storage local bajo `rootDir` con validación estricta de clave y ruta. */
export function createLocalStorage(rootDir: string): ObjectStorage {
  const root = path.resolve(rootDir);

  function resolveKey(key: string): string {
    if (!isValidObjectKey(key)) {
      throw new Error(`Clave de objeto inválida: ${key}`);
    }
    const abs = path.resolve(root, ...key.split('/'));
    if (!abs.startsWith(root + path.sep)) {
      throw new Error(`Clave fuera del directorio de almacenamiento: ${key}`);
    }
    return abs;
  }

  return {
    kind: 'local',
    async put(key, bytes, _contentType) {
      const abs = resolveKey(key);
      await fs.mkdir(path.dirname(abs), { recursive: true });
      await fs.writeFile(abs, bytes);
    },
    async get(key) {
      const abs = resolveKey(key);
      try {
        const buf = await fs.readFile(abs);
        return { bytes: new Uint8Array(buf), contentType: contentTypeForKey(key) };
      } catch (err) {
        if (isEnoent(err)) return null;
        throw err;
      }
    },
    async delete(key) {
      const abs = resolveKey(key);
      try {
        await fs.unlink(abs);
      } catch (err) {
        if (isEnoent(err)) return;
        throw err;
      }
    },
  };
}

export interface R2ClientLike {
  send(command: unknown): Promise<unknown>;
}

export interface R2StorageDeps {
  /** Cliente inyectable para tests; si falta se carga `@aws-sdk/client-s3`. */
  client?: R2ClientLike;
}

interface S3Module {
  S3Client: new (config: {
    region: string;
    endpoint: string;
    credentials: { accessKeyId: string; secretAccessKey: string };
  }) => R2ClientLike;
  PutObjectCommand: new (input: Record<string, unknown>) => unknown;
  GetObjectCommand: new (input: Record<string, unknown>) => unknown;
  DeleteObjectCommand: new (input: Record<string, unknown>) => unknown;
}

async function loadS3(): Promise<S3Module> {
  const mod = (await import('@aws-sdk/client-s3')) as unknown as S3Module;
  return mod;
}

async function createDefaultR2Client(config: R2Config): Promise<R2ClientLike> {
  const { S3Client } = await loadS3();
  return new S3Client({
    region: 'auto',
    endpoint: `https://${config.accountId}.r2.cloudflarestorage.com`,
    credentials: {
      accessKeyId: config.accessKeyId,
      secretAccessKey: config.secretAccessKey,
    },
  });
}

function isNotFoundError(err: unknown): boolean {
  if (typeof err !== 'object' || err === null) return false;
  const e = err as {
    name?: unknown;
    Code?: unknown;
    code?: unknown;
    $metadata?: { httpStatusCode?: unknown };
  };
  if (e.name === 'NoSuchKey' || e.name === 'NotFound') return true;
  if (e.Code === 'NoSuchKey' || e.code === 'NoSuchKey') return true;
  return e.$metadata?.httpStatusCode === 404;
}

function assertValidR2Key(key: string): void {
  if (!isValidObjectKey(key)) {
    throw new Error(`Clave de objeto inválida: ${key}`);
  }
}

/** Storage Cloudflare R2 con cliente S3 inyectable para pruebas. */
export function createR2Storage(config: R2Config, deps: R2StorageDeps = {}): ObjectStorage {
  let clientPromise: Promise<R2ClientLike> | null = deps.client
    ? Promise.resolve(deps.client)
    : null;

  function getClient(): Promise<R2ClientLike> {
    if (!clientPromise) clientPromise = createDefaultR2Client(config);
    return clientPromise;
  }

  return {
    kind: 'r2',
    async put(key, bytes, contentType) {
      assertValidR2Key(key);
      const { PutObjectCommand } = await loadS3();
      const client = await getClient();
      await client.send(
        new PutObjectCommand({
          Bucket: config.bucket,
          Key: key,
          Body: bytes,
          ContentType: contentType,
        }),
      );
    },
    async get(key) {
      assertValidR2Key(key);
      const { GetObjectCommand } = await loadS3();
      const client = await getClient();
      let output: unknown;
      try {
        output = await client.send(new GetObjectCommand({ Bucket: config.bucket, Key: key }));
      } catch (err) {
        if (isNotFoundError(err)) return null;
        throw err;
      }
      const out = (output ?? {}) as {
        Body?: { transformToByteArray?: () => Promise<Uint8Array>; bytes?: Uint8Array };
        ContentType?: string;
      };
      const body = out.Body;
      if (!body) return null;
      let bytes: Uint8Array;
      if (typeof body.transformToByteArray === 'function') {
        bytes = await body.transformToByteArray();
      } else if (body.bytes instanceof Uint8Array) {
        bytes = body.bytes;
      } else {
        return null;
      }
      return {
        bytes,
        contentType: out.ContentType || contentTypeForKey(key),
      };
    },
    async delete(key) {
      assertValidR2Key(key);
      const { DeleteObjectCommand } = await loadS3();
      const client = await getClient();
      await client.send(new DeleteObjectCommand({ Bucket: config.bucket, Key: key }));
    },
  };
}

const storageCache = new Map<string, ObjectStorage>();

/**
 * Storage de la app según entorno: R2 si la configuración está completa; si
 * no, local en `UPLOAD_DIR` o `data/uploads`. Cachea la instancia (y el
 * cliente S3) por configuración para no recrearla en cada petición.
 */
export function getStorage(env: Env = process.env): ObjectStorage {
  const config = getR2Config(env);
  if (config) {
    const cacheKey = `r2:${JSON.stringify(config)}`;
    let storage = storageCache.get(cacheKey);
    if (!storage) {
      storage = createR2Storage(config);
      storageCache.set(cacheKey, storage);
    }
    return storage;
  }
  const uploadDir = readEnv(env, 'UPLOAD_DIR');
  const rootDir = path.resolve(/*turbopackIgnore: true*/ uploadDir || path.join(process.cwd(), 'data', 'uploads'));
  const cacheKey = `local:${rootDir}`;
  let storage = storageCache.get(cacheKey);
  if (!storage) {
    storage = createLocalStorage(rootDir);
    storageCache.set(cacheKey, storage);
  }
  return storage;
}
