/**
 * Helpers HTTP para route handlers: respuestas JSON con `{ error, code }`,
 * `Cache-Control: no-store`, comprobación de mismo origen y límite de cuerpo.
 */
import { AuthError } from './auth';

export const MAX_JSON_BYTES = 8192;

export class HttpError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, message: string, code: string) {
    super(message);
    this.name = 'HttpError';
    this.status = status;
    this.code = code;
  }
}

export function json(body: unknown, status = 200, headers?: HeadersInit): Response {
  const finalHeaders = new Headers(headers);
  if (!finalHeaders.has('cache-control')) finalHeaders.set('Cache-Control', 'no-store');
  return Response.json(body, { status, headers: finalHeaders });
}

export function jsonError(
  status: number,
  message: string,
  code: string,
  headers?: HeadersInit,
): Response {
  return json({ error: message, code }, status, headers);
}

export function emptyResponse(status: number, headers?: HeadersInit): Response {
  const finalHeaders = new Headers(headers);
  if (!finalHeaders.has('cache-control')) finalHeaders.set('Cache-Control', 'no-store');
  return new Response(null, { status, headers: finalHeaders });
}

export function errorResponse(err: unknown): Response {
  if (err instanceof AuthError || err instanceof HttpError) {
    return jsonError(err.status, err.message, err.code);
  }
  // Solo el código (p. ej. EMAXCONNSESSION) en logs del servidor; nunca el mensaje
  // ni detalles que puedan incluir datos de entrada o credenciales.
  const code =
    typeof err === 'object' &&
    err !== null &&
    'code' in err &&
    typeof (err as { code?: unknown }).code === 'string'
      ? (err as { code: string }).code.slice(0, 40)
      : 'UNKNOWN';
  console.error('[api] unexpected error', code);
  return jsonError(500, 'Error interno', 'INTERNAL_ERROR');
}

/**
 * True si no hay cabecera `Origin` o si su host coincide con el de
 * `x-forwarded-host`, `host` o la URL de la petición.
 */
export function isSameOrigin(request: Request): boolean {
  const origin = request.headers.get('origin');
  if (origin === null) return true;
  let originHost: string;
  try {
    originHost = new URL(origin).host.toLowerCase();
  } catch {
    return false;
  }
  const forwarded = request.headers.get('x-forwarded-host');
  const firstForwarded = forwarded ? forwarded.split(',')[0]?.trim() : undefined;
  let targetHost = firstForwarded || request.headers.get('host')?.trim() || '';
  if (!targetHost) {
    try {
      targetHost = new URL(request.url).host;
    } catch {
      return false;
    }
  }
  return originHost === targetHost.toLowerCase();
}

/** IP del cliente para rate limit: primer valor de `x-forwarded-for` o `local`. */
export function clientKey(request: Request): string {
  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded) {
    const first = forwarded.split(',')[0]?.trim();
    if (first) return first;
  }
  return 'local';
}

/** Lee y valida un cuerpo JSON con límite de tamaño (cabecera y bytes reales). */
export async function readJsonBody(
  request: Request,
  maxBytes = MAX_JSON_BYTES,
): Promise<unknown> {
  const contentLength = request.headers.get('content-length');
  if (contentLength !== null) {
    const size = Number(contentLength);
    if (!Number.isFinite(size) || size < 0) {
      throw new HttpError(400, 'Cabecera Content-Length inválida', 'INVALID_CONTENT_LENGTH');
    }
    if (size > maxBytes) {
      throw new HttpError(413, 'El cuerpo de la petición es demasiado grande', 'PAYLOAD_TOO_LARGE');
    }
  }
  const raw = await request.text();
  if (new TextEncoder().encode(raw).length > maxBytes) {
    throw new HttpError(413, 'El cuerpo de la petición es demasiado grande', 'PAYLOAD_TOO_LARGE');
  }
  if (raw.trim() === '') {
    throw new HttpError(400, 'El cuerpo JSON está vacío', 'INVALID_JSON');
  }
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    throw new HttpError(400, 'El cuerpo no es un JSON válido', 'INVALID_JSON');
  }
}

export function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
