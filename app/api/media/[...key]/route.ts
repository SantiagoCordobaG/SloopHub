import { errorResponse, jsonError } from '@/lib/http';
import { contentTypeForKey, getStorage, isValidObjectKey } from '@/lib/storage';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const IMMUTABLE_CACHE = 'public, max-age=31536000, immutable';

function mediaHeaders(contentType: string): Headers {
  return new Headers({
    'Content-Type': contentType,
    'Cache-Control': IMMUTABLE_CACHE,
    'Accept-Ranges': 'bytes',
    'Content-Disposition': 'inline',
  });
}

function invalidRange(length: number): Response {
  return jsonError(416, 'Rango no válido', 'INVALID_RANGE', {
    'Content-Range': `bytes */${length}`,
  });
}

export async function GET(
  request: Request,
  context: { params: Promise<{ key: string[] }> },
): Promise<Response> {
  try {
    const { key: segments } = await context.params;
    const key = Array.isArray(segments) ? segments.join('/') : '';
    if (!key.startsWith('covers/') && !key.startsWith('audio/')) {
      return jsonError(404, 'Archivo no encontrado', 'MEDIA_NOT_FOUND');
    }
    if (!isValidObjectKey(key)) {
      return jsonError(404, 'Archivo no encontrado', 'MEDIA_NOT_FOUND');
    }

    const stored = await getStorage().get(key);
    if (!stored) {
      return jsonError(404, 'Archivo no encontrado', 'MEDIA_NOT_FOUND');
    }

    const bytes = new Uint8Array(stored.bytes);
    const length = bytes.length;
    const headers = mediaHeaders(contentTypeForKey(key));
    const rangeHeader = request.headers.get('range');

    if (rangeHeader === null) {
      headers.set('Content-Length', String(length));
      return new Response(bytes, { status: 200, headers });
    }

    const match = /^bytes=(\d*)-(\d*)$/.exec(rangeHeader.trim());
    if (!match || (match[1] === '' && match[2] === '')) {
      return invalidRange(length);
    }

    let start: number;
    let end: number;
    if (match[1] === '') {
      const suffix = Number(match[2]);
      if (!Number.isFinite(suffix) || suffix <= 0 || length === 0) {
        return invalidRange(length);
      }
      start = Math.max(length - suffix, 0);
      end = length - 1;
    } else {
      start = Number(match[1]);
      end = match[2] === '' ? length - 1 : Math.min(Number(match[2]), length - 1);
    }
    if (!Number.isFinite(start) || !Number.isFinite(end) || start > end || start >= length) {
      return invalidRange(length);
    }

    headers.set('Content-Range', `bytes ${start}-${end}/${length}`);
    headers.set('Content-Length', String(end - start + 1));
    return new Response(new Uint8Array(bytes.subarray(start, end + 1)), {
      status: 206,
      headers,
    });
  } catch (err) {
    return errorResponse(err);
  }
}
