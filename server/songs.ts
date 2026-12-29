import fs from 'node:fs';
import path from 'node:path';
import type { DB } from './db.js';
import type { AppConfig } from './config.js';
import type { SloopSection, SloopTrack } from './sloopsong.js';

export const GENRES = [
  'Techno',
  'Trance',
  'Synthwave',
  'Lo-Fi',
  'House',
  'Ambient',
  'Progressive',
  'Electro',
] as const;

export interface SongRow {
  id: number;
  user_id: number;
  title: string;
  genre: string;
  description: string;
  tags_json: string;
  bpm: number;
  musical_key: string;
  duration_sec: number;
  firmware: string;
  format_version: number;
  file_path: string;
  file_bytes: number;
  cover_path: string | null;
  audio_path: string | null;
  sections_json: string;
  tracks_json: string;
  pattern_length: number;
  order_json: string;
  created_at: string;
}

export interface SongJoinedRow extends SongRow {
  username: string;
  display_name: string;
  avatar_seed: string;
  likes: number;
  liked: number;
}

export interface SongSummary {
  id: number;
  title: string;
  genre: string;
  bpm: number;
  key: string;
  durationSec: number;
  firmware: string;
  coverUrl: string;
  hasAudio: boolean;
  likes: number;
  liked: boolean;
  createdAt: string;
  tags: string[];
  creator: { username: string; displayName: string; avatarSeed: string };
}

export interface SongDetail extends SongSummary {
  description: string;
  sections: SloopSection[];
  tracks: SloopTrack[];
  patternLength: number;
  formatVersion: number;
  isOwner: boolean;
  downloadUrl: string;
  audioUrl: string | null;
}

export interface SongFilters {
  q?: string;
  genre?: string;
  bpmMin?: number;
  bpmMax?: number;
  firmware?: string;
  sort?: 'popular' | 'newest';
  limit?: number;
  offset?: number;
}

export const SONG_SELECT = `
  SELECT s.*, u.username, u.display_name, u.avatar_seed,
    (SELECT COUNT(*) FROM likes l WHERE l.song_id = s.id) AS likes,
    EXISTS(SELECT 1 FROM likes l2 WHERE l2.song_id = s.id AND l2.user_id = ?) AS liked
  FROM songs s JOIN users u ON u.id = s.user_id
`;

export function parseTags(tagsJson: string): string[] {
  try {
    const parsed: unknown = JSON.parse(tagsJson);
    return Array.isArray(parsed) ? parsed.filter((t): t is string => typeof t === 'string') : [];
  } catch {
    return [];
  }
}

export function toSongSummary(row: SongJoinedRow): SongSummary {
  return {
    id: row.id,
    title: row.title,
    genre: row.genre,
    bpm: row.bpm,
    key: row.musical_key,
    durationSec: row.duration_sec,
    firmware: row.firmware,
    coverUrl: `/api/songs/${row.id}/cover`,
    hasAudio: Boolean(row.audio_path),
    likes: Number(row.likes) || 0,
    liked: Boolean(row.liked),
    createdAt: row.created_at,
    tags: parseTags(row.tags_json),
    creator: {
      username: row.username,
      displayName: row.display_name,
      avatarSeed: row.avatar_seed,
    },
  };
}

function escapeLike(input: string): string {
  return input.replace(/[\\%_]/g, (ch) => `\\${ch}`);
}

function buildWhere(filters: SongFilters): { sql: string; params: unknown[] } {
  const clauses: string[] = [];
  const params: unknown[] = [];

  const q = filters.q?.trim();
  if (q) {
    const like = `%${escapeLike(q)}%`;
    clauses.push(
      `(s.title LIKE ? ESCAPE '\\' OR u.username LIKE ? ESCAPE '\\' OR u.display_name LIKE ? ESCAPE '\\' OR s.genre LIKE ? ESCAPE '\\' OR s.tags_json LIKE ? ESCAPE '\\' OR s.description LIKE ? ESCAPE '\\')`,
    );
    params.push(like, like, like, like, like, like);
  }
  if (filters.genre) {
    clauses.push('s.genre = ?');
    params.push(filters.genre);
  }
  if (filters.bpmMin !== undefined) {
    clauses.push('s.bpm >= ?');
    params.push(filters.bpmMin);
  }
  if (filters.bpmMax !== undefined) {
    clauses.push('s.bpm <= ?');
    params.push(filters.bpmMax);
  }
  if (filters.firmware) {
    clauses.push('s.firmware = ?');
    params.push(filters.firmware);
  }
  return { sql: clauses.length ? `WHERE ${clauses.join(' AND ')}` : '', params };
}

export function listSongs(
  db: DB,
  filters: SongFilters,
  viewerId: number | null,
): { items: SongSummary[]; total: number; genres: string[]; firmwares: string[] } {
  const viewer = viewerId ?? 0;
  const limit = Math.min(Math.max(filters.limit ?? 24, 1), 50);
  const offset = Math.max(filters.offset ?? 0, 0);
  const where = buildWhere(filters);
  const order =
    filters.sort === 'newest'
      ? 'ORDER BY s.created_at DESC, s.id DESC'
      : 'ORDER BY likes DESC, s.created_at DESC, s.id DESC';

  const rows = db
    .prepare(`${SONG_SELECT} ${where.sql} ${order} LIMIT ? OFFSET ?`)
    .all(viewer, ...where.params, limit, offset) as SongJoinedRow[];
  const countRow = db
    .prepare(`SELECT COUNT(*) AS c FROM songs s JOIN users u ON u.id = s.user_id ${where.sql}`)
    .get(...where.params) as { c: number };

  const genres = (
    db.prepare('SELECT DISTINCT genre FROM songs ORDER BY genre ASC').all() as { genre: string }[]
  ).map((r) => r.genre);
  const firmwares = (
    db.prepare('SELECT DISTINCT firmware FROM songs ORDER BY firmware ASC').all() as {
      firmware: string;
    }[]
  ).map((r) => r.firmware);

  return {
    items: rows.map(toSongSummary),
    total: countRow.c,
    genres,
    firmwares,
  };
}

export function getSongJoinedRow(db: DB, id: number, viewerId: number | null): SongJoinedRow | undefined {
  return db.prepare(`${SONG_SELECT} WHERE s.id = ?`).get(viewerId ?? 0, id) as SongJoinedRow | undefined;
}

export function getSongRow(db: DB, id: number): SongRow | undefined {
  return db.prepare('SELECT * FROM songs WHERE id = ?').get(id) as SongRow | undefined;
}

export function toSongDetail(row: SongJoinedRow, viewerId: number | null): SongDetail {
  const summary = toSongSummary(row);
  let sections: SloopSection[] = [];
  let tracks: SloopTrack[] = [];
  try {
    sections = JSON.parse(row.sections_json) as SloopSection[];
  } catch {
    sections = [];
  }
  try {
    tracks = JSON.parse(row.tracks_json) as SloopTrack[];
  } catch {
    tracks = [];
  }
  return {
    ...summary,
    description: row.description,
    sections,
    tracks,
    patternLength: row.pattern_length,
    formatVersion: row.format_version,
    isOwner: viewerId !== null && viewerId === row.user_id,
    downloadUrl: `/api/songs/${row.id}/download`,
    audioUrl: row.audio_path ? `/api/songs/${row.id}/audio` : null,
  };
}

export function getSongDetail(
  db: DB,
  id: number,
  viewerId: number | null,
): { song: SongDetail; related: SongSummary[] } | null {
  const row = getSongJoinedRow(db, id, viewerId);
  if (!row) return null;
  const relatedRows = db
    .prepare(
      `${SONG_SELECT} WHERE s.genre = ? AND s.id <> ? ORDER BY likes DESC, s.created_at DESC, s.id DESC LIMIT 4`,
    )
    .all(viewerId ?? 0, row.genre, row.id) as SongJoinedRow[];
  return {
    song: toSongDetail(row, viewerId),
    related: relatedRows.map(toSongSummary),
  };
}

/* ------------------------------ file paths ------------------------------- */

/**
 * Las rutas guardadas en BD son relativas:
 *  - `public/...` → relativa a PUBLIC_DIR (semillas y assets demo)
 *  - `uploads/...` → relativa a DATA_DIR (subidas de usuarios)
 */
export function resolveStoredPath(config: AppConfig, rel: string | null | undefined): string | null {
  if (!rel) return null;
  let base: string;
  let sub: string;
  if (rel.startsWith('public/')) {
    base = config.publicDir;
    sub = rel.slice('public/'.length);
  } else if (rel.startsWith('uploads/')) {
    base = config.uploadDir;
    sub = rel.slice('uploads/'.length);
  } else {
    return null;
  }
  const abs = path.resolve(base, sub);
  if (abs !== base && !abs.startsWith(base + path.sep)) return null;
  return abs;
}

export function safeUnlink(filePath: string): void {
  try {
    fs.unlinkSync(filePath);
  } catch {
    /* archivo ausente o no borrable: se ignora */
  }
}

/* --------------------------------- covers -------------------------------- */

interface Palette {
  bg: string;
  accent: string;
  dim: string;
}

const PALETTES: Record<string, Palette> = {
  Techno: { bg: '#0b0d10', accent: '#00e5a0', dim: '#17322a' },
  Trance: { bg: '#0a0f1f', accent: '#6ee7ff', dim: '#1e2a5c' },
  Synthwave: { bg: '#170b20', accent: '#ff4fd8', dim: '#4a1d5c' },
  'Lo-Fi': { bg: '#14110c', accent: '#e0b877', dim: '#463a26' },
  House: { bg: '#0c1412', accent: '#ffd23f', dim: '#1f5a45' },
  Ambient: { bg: '#08131a', accent: '#7dd3fc', dim: '#14405a' },
  Progressive: { bg: '#0d0b1a', accent: '#a78bfa', dim: '#34216b' },
  Electro: { bg: '#111009', accent: '#f97316', dim: '#3a2a1a' },
};

const DEFAULT_PALETTE: Palette = { bg: '#0b0d10', accent: '#00e5a0', dim: '#17322a' };

function escapeXml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function simpleHash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

function wrapTitle(title: string, maxChars = 12): string[] {
  const words = title.trim().split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length <= maxChars) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      if (word.length > maxChars) {
        let rest = word;
        while (rest.length > maxChars) {
          lines.push(rest.slice(0, maxChars));
          rest = rest.slice(maxChars);
        }
        current = rest;
      } else {
        current = word;
      }
    }
  }
  if (current) lines.push(current);
  return lines.slice(0, 3);
}

/** Portada SVG determinista (misma canción → mismo SVG). */
export function renderCoverSvg(song: { title: string; genre: string }): string {
  const palette = PALETTES[song.genre] ?? DEFAULT_PALETTE;
  const hash = simpleHash(`${song.genre}:${song.title}`);
  const lines = wrapTitle(song.title.toUpperCase());
  const longest = Math.max(1, ...lines.map((l) => l.length));
  const fontSize = longest <= 7 ? 76 : longest <= 10 ? 58 : 44;
  const lineHeight = Math.round(fontSize * 1.08);
  const startY = 300 - Math.round(((lines.length - 1) * lineHeight) / 2);

  const bars: string[] = [];
  const barCount = 24;
  for (let i = 0; i < barCount; i++) {
    const bit = (hash >>> (i % 32)) & 1;
    const bit2 = (hash >>> ((i * 7 + 3) % 32)) & 1;
    const h = 14 + ((bit ? 46 : 0) + (bit2 ? 26 : 0) + ((i * 13) % 17));
    const x = 36 + i * 22;
    bars.push(
      `<rect x="${x}" y="${500 - h}" width="14" height="${h}" fill="${i % 5 === 0 ? palette.accent : palette.dim}"/>`,
    );
  }

  const gridLines: string[] = [];
  for (let i = 1; i < 12; i++) {
    const x = i * 50;
    const y = i * 50;
    gridLines.push(`<line x1="${x}" y1="0" x2="${x}" y2="600" stroke="${palette.dim}" stroke-width="1" opacity="0.35"/>`);
    gridLines.push(`<line x1="0" y1="${y}" x2="600" y2="${y}" stroke="${palette.dim}" stroke-width="1" opacity="0.35"/>`);
  }

  const titleSvg = lines
    .map(
      (line, i) =>
        `<text x="44" y="${startY + i * lineHeight}" fill="#f4f7f5" font-family="Terminus, 'Courier New', monospace" font-weight="bold" font-size="${fontSize}" letter-spacing="1">${escapeXml(line)}</text>`,
    )
    .join('');

  return `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="600" viewBox="0 0 600 600" role="img" aria-label="Portada de ${escapeXml(song.title)}">
<rect width="600" height="600" fill="${palette.bg}"/>
${gridLines.join('')}
<rect x="20" y="20" width="560" height="560" fill="none" stroke="${palette.accent}" stroke-width="2"/>
<rect x="44" y="52" width="${Math.min(220, 90 + (hash % 130))}" height="8" fill="${palette.accent}"/>
<text x="44" y="86" fill="${palette.accent}" font-family="Terminus, 'Courier New', monospace" font-size="22" letter-spacing="3">${escapeXml(song.genre.toUpperCase())}</text>
${titleSvg}
${bars.join('')}
<text x="44" y="552" fill="${palette.accent}" font-family="Terminus, 'Courier New', monospace" font-size="18" letter-spacing="3">SLOOPHUB · .SLOOPSONG</text>
</svg>
`;
}

export function slugify(text: string): string {
  const slug = text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  return slug || 'cancion';
}

export function contentTypeForFile(filePath: string): string {
  const ext = path.extname(filePath).toLowerCase();
  switch (ext) {
    case '.mp3':
      return 'audio/mpeg';
    case '.ogg':
      return 'audio/ogg';
    case '.wav':
      return 'audio/wav';
    case '.m4a':
      return 'audio/mp4';
    case '.webp':
      return 'image/webp';
    case '.jpg':
    case '.jpeg':
      return 'image/jpeg';
    case '.png':
      return 'image/png';
    default:
      return 'application/octet-stream';
  }
}
