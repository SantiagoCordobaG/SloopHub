import { findSessionUser, getSessionToken } from '@/lib/auth';
import { getDb } from '@/lib/db';
import { errorResponse, json } from '@/lib/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<Response> {
  try {
    const token = getSessionToken(request);
    if (!token) return json({ user: null });
    const db = await getDb();
    const user = await findSessionUser(db, token);
    return json({ user });
  } catch (err) {
    return errorResponse(err);
  }
}
