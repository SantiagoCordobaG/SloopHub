import {
  buildClearSessionCookie,
  destroySession,
  getSessionToken,
  shouldUseSecureCookie,
} from '@/lib/auth';
import { getDb } from '@/lib/db';
import { emptyResponse, errorResponse, isSameOrigin, jsonError } from '@/lib/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: Request): Promise<Response> {
  try {
    if (!isSameOrigin(request)) {
      return jsonError(403, 'Origen no permitido', 'CROSS_ORIGIN');
    }
    const token = getSessionToken(request);
    if (token) {
      const db = await getDb();
      await destroySession(db, token);
    }
    const cookie = buildClearSessionCookie(shouldUseSecureCookie());
    return emptyResponse(204, { 'Set-Cookie': cookie });
  } catch (err) {
    return errorResponse(err);
  }
}
