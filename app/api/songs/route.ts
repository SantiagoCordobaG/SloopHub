import { revalidateTag } from 'next/cache';
import { findSessionUser, getSessionToken } from '@/lib/auth';
import { getDb } from '@/lib/db';
import {
  clientKey,
  errorResponse,
  isSameOrigin,
  json,
  jsonError,
  HttpError,
} from '@/lib/http';
import { CATALOG_TAG } from '@/lib/cached-queries';
import { createDbRateLimiter } from '@/lib/rate-limit';
import { verifyTurnstileToken } from '@/lib/turnstile';
import { getStorage } from '@/lib/storage';
import { createSongFromUpload, type UploadFileInput } from '@/lib/upload';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MAX_REQUEST_BYTES = 10 * 1024 * 1024;
const UPLOAD_WINDOW_MS = 60 * 60 * 1000;

function isFile(value: unknown): value is File {
  if (typeof value !== 'object' || value === null) return false;
  const v = value as Partial<File>;
  return (
    typeof v.name === 'string' &&
    typeof v.size === 'number' &&
    typeof v.type === 'string' &&
    typeof v.arrayBuffer === 'function'
  );
}

function formString(form: FormData, name: string): string {
  const value = form.get(name);
  return typeof value === 'string' ? value : '';
}

async function fileInput(file: File): Promise<UploadFileInput> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  return { bytes, originalName: file.name, mime: file.type || undefined };
}

/** Devuelve el archivo opcional o `null` si no viene o viene vacío. */
async function optionalFile(value: FormDataEntryValue | null, field: string): Promise<UploadFileInput | null> {
  if (value === null) return null;
  if (typeof value === 'string') {
    if (value === '') return null;
    throw new HttpError(400, `El campo ${field} no es un archivo válido`, 'INVALID_FORM');
  }
  if (isFile(value)) {
    if (value.size === 0) return null;
    return fileInput(value);
  }
  throw new HttpError(400, `El campo ${field} no es un archivo válido`, 'INVALID_FORM');
}

export async function POST(request: Request): Promise<Response> {
  try {
    if (!isSameOrigin(request)) {
      return jsonError(403, 'Origen no permitido', 'CROSS_ORIGIN');
    }

    // Sesión antes de leer el cuerpo: un anónimo nunca llega al multipart.
    const token = getSessionToken(request);
    if (!token) {
      return jsonError(401, 'Inicia sesión para subir canciones', 'AUTH_REQUIRED');
    }
    const db = await getDb();
    const user = await findSessionUser(db, token);
    if (!user) {
      return jsonError(401, 'Inicia sesión para subir canciones', 'AUTH_REQUIRED');
    }

    const limiter = createDbRateLimiter(db, { limit: 20, windowMs: UPLOAD_WINDOW_MS });
    const rate = await limiter.check(`upload:${user.id}`);
    if (!rate.allowed) {
      return jsonError(
        429,
        'Has subido demasiadas canciones. Inténtalo de nuevo más tarde',
        'RATE_LIMITED',
        { 'Retry-After': String(rate.retryAfterSec) },
      );
    }

    const contentLength = request.headers.get('content-length');
    if (contentLength !== null) {
      const size = Number(contentLength);
      if (Number.isFinite(size) && size > MAX_REQUEST_BYTES) {
        return jsonError(413, 'El cuerpo de la petición es demasiado grande', 'PAYLOAD_TOO_LARGE');
      }
    }

    let form: FormData;
    try {
      form = await request.formData();
    } catch {
      throw new HttpError(400, 'El formulario no es válido', 'INVALID_FORM');
    }

    if (form.get('audio') !== null) {
      throw new HttpError(
        400,
        'El audio de vista previa no está permitido; solo se admite .sloopsong y portada opcional',
        'INVALID_FORM',
      );
    }

    const ip = clientKey(request);
    const turnstile = await verifyTurnstileToken(
      formString(form, 'turnstileToken') || undefined,
      ip === 'local' ? undefined : ip,
    );
    if (!turnstile.ok) {
      return jsonError(turnstile.status, turnstile.message, turnstile.code);
    }

    const fileEntry = form.get('file');
    if (!isFile(fileEntry) || fileEntry.size <= 0) {
      throw new HttpError(400, 'Falta el archivo .sloopsong', 'FILE_REQUIRED');
    }
    const file = await fileInput(fileEntry);

    const title = formString(form, 'title');
    const genre = formString(form, 'genre');
    const description = formString(form, 'description');
    const tagsRaw = formString(form, 'tags');
    const tags = tagsRaw
      .split(',')
      .map((t) => t.trim())
      .filter((t) => t.length > 0);

    const cover = await optionalFile(form.get('cover'), 'cover');

    const created = await createSongFromUpload(db, getStorage(), user.id, {
      file: { bytes: file.bytes, originalName: file.originalName ?? '', mime: file.mime },
      title,
      genre,
      description,
      tags,
      cover,
    });

    revalidateTag(CATALOG_TAG, { expire: 0 });

    return json(
      {
        song: {
          id: created.id,
          slug: created.slug,
          title: created.title,
          url: `/song/${created.slug}`,
        },
      },
      201,
    );
  } catch (err) {
    return errorResponse(err);
  }
}
