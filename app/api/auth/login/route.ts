import {
  AuthError,
  buildSessionCookie,
  createSession,
  loginUser,
  shouldUseSecureCookie,
} from '@/lib/auth';
import { getDb } from '@/lib/db';
import {
  clientKey,
  errorResponse,
  isPlainObject,
  isSameOrigin,
  json,
  jsonError,
  readJsonBody,
} from '@/lib/http';
import { createRateLimiter } from '@/lib/rate-limit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const limiter = createRateLimiter({ limit: 10, windowMs: 10 * 60 * 1000 });

function asString(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

export async function POST(request: Request): Promise<Response> {
  try {
    if (!isSameOrigin(request)) {
      return jsonError(403, 'Origen no permitido', 'CROSS_ORIGIN');
    }
    const rate = limiter.check(clientKey(request));
    if (!rate.allowed) {
      return jsonError(
        429,
        'Demasiados intentos. Inténtalo de nuevo más tarde',
        'RATE_LIMITED',
        { 'Retry-After': String(rate.retryAfterSec) },
      );
    }
    const body = await readJsonBody(request);
    if (!isPlainObject(body)) {
      throw new AuthError(401, 'Usuario o contraseña incorrectos', 'INVALID_CREDENTIALS');
    }
    const db = await getDb();
    const user = await loginUser(db, {
      username: asString(body.username),
      password: asString(body.password),
    });
    const session = await createSession(db, user.id);
    const cookie = buildSessionCookie(session.token, shouldUseSecureCookie());
    return json({ user }, 200, { 'Set-Cookie': cookie });
  } catch (err) {
    return errorResponse(err);
  }
}
