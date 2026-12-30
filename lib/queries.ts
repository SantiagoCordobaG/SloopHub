/**
 * Consultas de lectura (server-side, parametrizadas y testeables con un `Db`
 * inyectado). Nada de SQL concatenado con datos de usuario; los filtros usan
 * marcadores `$n`. Las listas privadas nunca salen en consultas públicas.
 */
import type { Db } from './db';
import type { SloopSection, SloopTrack } from './sloopsong';
import type {
  ExploreData,
  LibraryFacets,
  ListDetail,
  ListInfo,
  ProfileDetail,
  SongDetail,
  SongFilters,
  SongListResult,
  SongSummary,
} from './types';

interface SongSummaryRow {
  id: string;
  slug: string;
  title: string;
  genre: string;
  tags: unknown;
  bpm: number;
  musical_key: string;
  duration_sec: number;
  firmware: string;
  cover_url: string | null;
  created_at: Date | string;
  username: string;
  display_name: string;
  avatar_seed: string;
  likes: number;
}

interface SongDetailRow extends SongSummaryRow {
  description: string;
  format_version: number;
  sections: unknown;
  tracks: unknown;
  pattern_length: number;
}

interface ListRow {
  id: string;
  name: string;
  description: string;
  is_public: boolean;
  created_at: Date | string;
  updated_at: Date | string;
  username: string;
  display_name: string;
  avatar_seed: string;
  song_count: number;
  covers: unknown;
}

/** Columnas que necesita `SongSummary` (listados, explore, perfil, listas y relacionadas). */
const SONG_SUMMARY_SELECT = `
  SELECT s.id::text AS id, s.slug, s.title, s.genre, s.tags, s.bpm,
         s.musical_key, s.duration_sec, s.firmware, s.cover_url, s.created_at,
         p.username, p.display_name, p.avatar_seed,
         (SELECT COUNT(*)::int FROM public.likes l WHERE l.song_id = s.id) AS likes
  FROM public.songs s
  JOIN public.profiles p ON p.id = s.creator_id
`;

/** Columnas adicionales para la ficha completa (`SongDetail`). */
const SONG_DETAIL_SELECT = `
  SELECT s.id::text AS id, s.slug, s.title, s.genre, s.description, s.tags, s.bpm,
         s.musical_key, s.duration_sec, s.firmware, s.format_version, s.sections,
         s.tracks, s.pattern_length, s.cover_url, s.created_at,
         p.username, p.display_name, p.avatar_seed,
         (SELECT COUNT(*)::int FROM public.likes l WHERE l.song_id = s.id) AS likes
  FROM public.songs s
  JOIN public.profiles p ON p.id = s.creator_id
`;

const LIST_SELECT = `
  SELECT l.id::text AS id, l.name, l.description, l.is_public, l.created_at, l.updated_at,
         p.username, p.display_name, p.avatar_seed,
         (SELECT COUNT(*)::int FROM public.list_songs ls WHERE ls.list_id = l.id) AS song_count,
         ARRAY(
           SELECT s.cover_url
           FROM public.list_songs ls
           JOIN public.songs s ON s.id = ls.song_id
           WHERE ls.list_id = l.id AND s.cover_url IS NOT NULL
           ORDER BY ls.added_at DESC, s.id DESC
           LIMIT 4
         ) AS covers
  FROM public.lists l
  JOIN public.profiles p ON p.id = l.user_id
`;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function iso(value: Date | string): string {
  if (value instanceof Date) return value.toISOString();
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? String(value) : parsed.toISOString();
}

function asStringArray(value: unknown): string[] {
  if (Array.isArray(value)) return value.filter((v): v is string => typeof v === 'string');
  if (typeof value === 'string') {
    try {
      const parsed: unknown = JSON.parse(value);
      return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === 'string') : [];
    } catch {
      return [];
    }
  }
  return [];
}

function asJsonArray<T>(value: unknown): T[] {
  if (Array.isArray(value)) return value as T[];
  if (typeof value === 'string') {
    try {
      const parsed: unknown = JSON.parse(value);
      return Array.isArray(parsed) ? (parsed as T[]) : [];
    } catch {
      return [];
    }
  }
  return [];
}

function toSongSummary(row: SongSummaryRow): SongSummary {
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    genre: row.genre,
    bpm: Number(row.bpm),
    key: row.musical_key,
    durationSec: Number(row.duration_sec),
    firmware: row.firmware,
    coverUrl: row.cover_url,
    likes: Number(row.likes) || 0,
    createdAt: iso(row.created_at),
    tags: asStringArray(row.tags),
    creator: {
      username: row.username,
      displayName: row.display_name,
      avatarSeed: row.avatar_seed,
    },
  };
}

function toListInfo(row: ListRow, forcePublic: boolean): ListInfo {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    isPublic: forcePublic ? true : Boolean(row.is_public),
    createdAt: iso(row.created_at),
    updatedAt: iso(row.updated_at),
    username: row.username,
    displayName: row.display_name,
    avatarSeed: row.avatar_seed,
    songCount: Number(row.song_count) || 0,
    covers: asStringArray(row.covers),
  };
}

/** Escapa comodines y barra invertida para usar con `ILIKE ... ESCAPE '\'`. */
export function escapeLike(input: string): string {
  return input.replace(/[\\%_]/g, (ch) => `\\${ch}`);
}

function buildSongWhere(filters: SongFilters): { sql: string; params: unknown[] } {
  const clauses: string[] = [];
  const params: unknown[] = [];
  const add = (value: unknown): string => {
    params.push(value);
    return `$${params.length}`;
  };

  const q = filters.q?.trim();
  if (q) {
    const p = add(`%${escapeLike(q)}%`);
    clauses.push(
      `(s.title ILIKE ${p} ESCAPE '\\' OR p.username ILIKE ${p} ESCAPE '\\' OR p.display_name ILIKE ${p} ESCAPE '\\' OR s.genre ILIKE ${p} ESCAPE '\\' OR s.description ILIKE ${p} ESCAPE '\\' OR array_to_string(s.tags, ' ') ILIKE ${p} ESCAPE '\\')`,
    );
  }
  if (filters.genre) {
    clauses.push(`s.genre = ${add(filters.genre)}`);
  }
  if (filters.bpmMin !== undefined && Number.isFinite(filters.bpmMin)) {
    clauses.push(`s.bpm >= ${add(Math.trunc(filters.bpmMin))}`);
  }
  if (filters.bpmMax !== undefined && Number.isFinite(filters.bpmMax)) {
    clauses.push(`s.bpm <= ${add(Math.trunc(filters.bpmMax))}`);
  }
  if (filters.firmware) {
    clauses.push(`s.firmware = ${add(filters.firmware)}`);
  }

  return { sql: clauses.length ? `WHERE ${clauses.join(' AND ')}` : '', params };
}

export async function listSongs(db: Db, filters: SongFilters = {}): Promise<SongListResult> {
  const rawLimit = filters.limit ?? 24;
  const rawOffset = filters.offset ?? 0;
  const limit = Math.min(Math.max(Number.isFinite(rawLimit) ? Math.trunc(rawLimit) : 24, 1), 60);
  const offset = Math.max(Number.isFinite(rawOffset) ? Math.trunc(rawOffset) : 0, 0);
  const where = buildSongWhere(filters);
  const order =
    filters.sort === 'newest'
      ? 'ORDER BY s.created_at DESC, s.id DESC'
      : 'ORDER BY likes DESC, s.created_at DESC, s.id DESC';

  const limitParam = where.params.length + 1;
  const offsetParam = where.params.length + 2;
  // Consultas independientes en paralelo (compatible con max_pipeline: 1, D17).
  const [rows, countRow, genreRows, firmwareRows] = await Promise.all([
    db.query<SongSummaryRow>(
      `${SONG_SUMMARY_SELECT} ${where.sql} ${order} LIMIT $${limitParam} OFFSET $${offsetParam}`,
      [...where.params, limit, offset],
    ),
    db.one<{ c: number }>(
      `SELECT COUNT(*)::int AS c
       FROM public.songs s
       JOIN public.profiles p ON p.id = s.creator_id
       ${where.sql}`,
      where.params,
    ),
    db.query<{ genre: string }>('SELECT DISTINCT genre FROM public.songs ORDER BY genre ASC'),
    db.query<{ firmware: string }>('SELECT DISTINCT firmware FROM public.songs ORDER BY firmware ASC'),
  ]);

  return {
    items: rows.map(toSongSummary),
    total: Number(countRow?.c ?? 0),
    genres: genreRows.map((r) => r.genre),
    firmwares: firmwareRows.map((r) => r.firmware),
  };
}

export async function getSongBySlug(
  db: Db,
  slug: string,
): Promise<{ song: SongDetail; related: SongSummary[] } | null> {
  const row = await db.one<SongDetailRow>(`${SONG_DETAIL_SELECT} WHERE s.slug = $1`, [slug]);
  if (!row) return null;

  const [creatorStats, publicLists, relatedRows] = await Promise.all([
    db.one<{ song_count: number; total_likes: number }>(
      `SELECT COUNT(*)::int AS song_count,
              COALESCE(SUM((SELECT COUNT(*) FROM public.likes l WHERE l.song_id = s2.id)), 0)::int AS total_likes
       FROM public.songs s2
       WHERE s2.creator_id = (
         SELECT creator_id FROM public.songs WHERE slug = $1
       )`,
      [slug],
    ),
    db.query<{ id: string; name: string }>(
      `SELECT l.id::text AS id, l.name
       FROM public.lists l
       JOIN public.list_songs ls ON ls.list_id = l.id
       WHERE ls.song_id = $1 AND l.is_public = true
       ORDER BY l.name ASC, l.id ASC`,
      [row.id],
    ),
    db.query<SongSummaryRow>(
      `${SONG_SUMMARY_SELECT} WHERE s.genre = $1 AND s.id <> $2
       ORDER BY likes DESC, s.created_at DESC, s.id DESC LIMIT 4`,
      [row.genre, row.id],
    ),
  ]);

  const summary = toSongSummary(row);
  const song: SongDetail = {
    ...summary,
    description: row.description,
    sections: asJsonArray<SloopSection>(row.sections),
    tracks: asJsonArray<SloopTrack>(row.tracks),
    patternLength: Number(row.pattern_length),
    formatVersion: Number(row.format_version),
    downloadUrl: `/api/songs/${row.slug}/download`,
    creatorTotalLikes: Number(creatorStats?.total_likes) || 0,
    creatorSongCount: Number(creatorStats?.song_count) || 0,
    publicLists: publicLists.map((l) => ({ id: l.id, name: l.name })),
  };

  return { song, related: relatedRows.map(toSongSummary) };
}

export async function getExplore(db: Db): Promise<ExploreData> {
  // Las 4 consultas son independientes: en paralelo (compatible con max_pipeline: 1, D17).
  const [trendingRows, newestRows, genreRows, creatorRows] = await Promise.all([
    db.query<SongSummaryRow>(
      `${SONG_SUMMARY_SELECT} ORDER BY likes DESC, s.created_at DESC, s.id DESC LIMIT 6`,
    ),
    db.query<SongSummaryRow>(
      `${SONG_SUMMARY_SELECT} ORDER BY s.created_at DESC, s.id DESC LIMIT 6`,
    ),
    db.query<{ name: string; count: number }>(
      `SELECT genre AS name, COUNT(*)::int AS count
       FROM public.songs GROUP BY genre ORDER BY count DESC, genre ASC`,
    ),
    db.query<{
      username: string;
      display_name: string;
      avatar_seed: string;
      song_count: number;
      total_likes: number;
    }>(
      `SELECT p.username, p.display_name, p.avatar_seed,
              COUNT(s.id)::int AS song_count,
              COALESCE(SUM((SELECT COUNT(*) FROM public.likes l WHERE l.song_id = s.id)), 0)::int AS total_likes
       FROM public.profiles p
       LEFT JOIN public.songs s ON s.creator_id = p.id
       GROUP BY p.id
       HAVING COUNT(s.id) > 0
       ORDER BY total_likes DESC, song_count DESC, p.username ASC
       LIMIT 8`,
    ),
  ]);

  return {
    trending: trendingRows.map(toSongSummary),
    newest: newestRows.map(toSongSummary),
    genres: genreRows.map((g) => ({ name: g.name, count: Number(g.count) })),
    creators: creatorRows.map((c) => ({
      username: c.username,
      displayName: c.display_name,
      avatarSeed: c.avatar_seed,
      totalLikes: Number(c.total_likes) || 0,
      songCount: Number(c.song_count) || 0,
    })),
  };
}

export async function getPublicLists(db: Db): Promise<ListInfo[]> {
  const rows = await db.query<ListRow>(
    `${LIST_SELECT} WHERE l.is_public = true ORDER BY l.updated_at DESC, l.id DESC`,
  );
  return rows.map((r) => toListInfo(r, true));
}

export async function getPublicListById(db: Db, id: string): Promise<ListDetail | null> {
  if (!UUID_RE.test(id)) return null;
  const row = await db.one<ListRow>(
    `${LIST_SELECT} WHERE l.id = $1 AND l.is_public = true`,
    [id],
  );
  if (!row) return null;
  const songRows = await db.query<SongSummaryRow>(
    `${SONG_SUMMARY_SELECT}
     JOIN public.list_songs ls ON ls.song_id = s.id
     WHERE ls.list_id = $1
     ORDER BY ls.added_at DESC, s.id DESC`,
    [id],
  );
  return {
    list: toListInfo(row, true),
    songs: songRows.map(toSongSummary),
  };
}

export async function getProfile(db: Db, username: string): Promise<ProfileDetail | null> {
  const normalized = username.trim().toLowerCase();
  if (!/^[a-z0-9_]{3,24}$/.test(normalized)) return null;
  const profile = await db.one<{
    username: string;
    display_name: string;
    avatar_seed: string;
    bio: string;
    created_at: Date | string;
  }>(
    `SELECT username, display_name, avatar_seed, bio, created_at
     FROM public.profiles WHERE username = $1`,
    [normalized],
  );
  if (!profile) return null;

  const songRows = await db.query<SongSummaryRow>(
    `${SONG_SUMMARY_SELECT} WHERE p.username = $1 ORDER BY s.created_at DESC, s.id DESC`,
    [normalized],
  );
  const listRows = await db.query<ListRow>(
    `${LIST_SELECT} WHERE p.username = $1 AND l.is_public = true
     ORDER BY l.updated_at DESC, l.id DESC`,
    [normalized],
  );
  const songs = songRows.map(toSongSummary);
  return {
    user: {
      username: profile.username,
      displayName: profile.display_name,
      avatarSeed: profile.avatar_seed,
      bio: profile.bio,
      createdAt: iso(profile.created_at),
      totalLikes: songs.reduce((sum, s) => sum + s.likes, 0),
      songCount: songs.length,
    },
    songs,
    lists: listRows.map((r) => toListInfo(r, true)),
  };
}

export async function getLibraryFacets(db: Db): Promise<LibraryFacets> {
  const genreRows = await db.query<{ genre: string }>(
    'SELECT DISTINCT genre FROM public.songs ORDER BY genre ASC',
  );
  const firmwareRows = await db.query<{ firmware: string }>(
    'SELECT DISTINCT firmware FROM public.songs ORDER BY firmware ASC',
  );
  const range = await db.one<{ min_bpm: number | null; max_bpm: number | null }>(
    'SELECT MIN(bpm)::int AS min_bpm, MAX(bpm)::int AS max_bpm FROM public.songs',
  );
  return {
    genres: genreRows.map((r) => r.genre),
    firmwares: firmwareRows.map((r) => r.firmware),
    bpmMin: Number(range?.min_bpm) || 0,
    bpmMax: Number(range?.max_bpm) || 0,
  };
}
