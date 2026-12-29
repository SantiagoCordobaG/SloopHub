import { getDb } from '@/lib/db';
import { errorResponse, jsonError } from '@/lib/http';
import { getStorage } from '@/lib/storage';
import { resolveDownload } from '@/lib/upload';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const SEED_URL_RE = /^\/seeds\/[a-z0-9-]+\.sloopsong$/;

export async function GET(
  request: Request,
  context: { params: Promise<{ slug: string }> },
): Promise<Response> {
  try {
    const { slug } = await context.params;
    const db = await getDb();
    const file = await resolveDownload(db, getStorage(), slug);
    if (!file) {
      // Fallback para entornos donde `public/` no está en el filesystem de la
      // función: si la canción apunta a una semilla estática, redirige a ella.
      const row = await db.one<{ file_url: string }>(
        'SELECT file_url FROM public.songs WHERE slug = $1',
        [slug],
      );
      if (row && SEED_URL_RE.test(row.file_url)) {
        return Response.redirect(new URL(row.file_url, request.url), 302);
      }
      return jsonError(404, 'Canción no encontrada', 'SONG_NOT_FOUND');
    }

    const headers = new Headers({
      'Content-Type': 'application/octet-stream',
      'Content-Disposition': `attachment; filename="${slug}.sloopsong"`,
      'Content-Length': String(file.bytes.length),
      'Cache-Control': 'public, max-age=0, must-revalidate',
    });
    if (file.sha256) {
      headers.set('ETag', `"${file.sha256}"`);
      headers.set('X-Content-SHA256', file.sha256);
    }
    return new Response(new Uint8Array(file.bytes), { status: 200, headers });
  } catch (err) {
    return errorResponse(err);
  }
}
