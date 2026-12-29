/**
 * Servicio de subida y descarga de canciones `.sloopsong`.
 * Valida archivo, metadatos, portada y audio; guarda objetos en el storage
 * inyectado con claves derivadas del UUID (nunca del nombre original), inserta
 * la fila en `public.songs` en transacción y limpia los objetos si algo falla.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import type { Db } from './db';
import { HttpError } from './http';
import { SloopError, parseSloopSong } from './sloopsong';
import { publicUrl, type ObjectStorage } from './storage';
import { GENRES } from './types';

export const MAX_SLOOPSONG_BYTES = 6 * 1024 * 1024;
export const MAX_COVER_BYTES = 3 * 1024 * 1024;
export const MIN_COVER_DIMENSION = 200;
export const MAX_COVER_DIMENSION = 600;
export const COVER_WEBP_QUALITY = 72;
const COVER_WEBP_EFFORT = 4;
const MAX_COVER_INPUT_PIXELS = 24_000_000;
export const MAX_AUDIO_BYTES = 15 * 1024 * 1024;
export const MIN_TITLE_LENGTH = 2;
export const MAX_TITLE_LENGTH = 80;
export const MAX_DESCRIPTION_LENGTH = 500;
export const MAX_TAGS = 6;
export const MAX_TAG_LENGTH = 24;

const SLUG_RE = /^[a-z0-9][a-z0-9-]{0,59}$/;
const SEED_URL_RE = /^\/seeds\/[a-z0-9-]+\.sloopsong$/;
const CONTROL_CHARS_RE = /[\u0000-\u001f\u007f]/;

function sha256Hex(bytes: Uint8Array): string {
  return crypto.createHash('sha256').update(bytes).digest('hex');
}

/** Escapa un array de textos como literal `text[]` de PostgreSQL. */
export function toPgTextArray(values: string[]): string {
  const escaped = values.map((v) => `"${v.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`);
  return `{${escaped.join(',')}}`;
}

/** Slug URL-safe determinista a partir del título (máx. 60, fallback `cancion`). */
export function slugify(text: string): string {
  const slug = (typeof text === 'string' ? text : '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
    .replace(/-+$/g, '');
  return slug || 'cancion';
}

/** Slug único: si `slug` existe, prueba `slug-2`, `slug-3`… (longitud ≤ 60). */
export async function uniqueSlug(db: Db, title: string): Promise<string> {
  const base = slugify(title);
  const exists = async (candidate: string): Promise<boolean> => {
    const row = await db.one<{ slug: string }>(
      'SELECT slug FROM public.songs WHERE slug = $1',
      [candidate],
    );
    return row !== null;
  };
  if (!(await exists(base))) return base;
  for (let n = 2; n <= 10000; n++) {
    const suffix = `-${n}`;
    const prefix = base.slice(0, 60 - suffix.length).replace(/-+$/g, '');
    const candidate = `${prefix || 'cancion'}${suffix}`;
    if (!(await exists(candidate))) return candidate;
  }
  throw new HttpError(409, 'No se pudo generar un slug único para el título', 'SLUG_CONFLICT');
}

export interface DetectedImage {
  ext: 'jpg' | 'png' | 'webp';
  mime: string;
}

function ascii(bytes: Uint8Array, start: number, end: number): string {
  let out = '';
  for (let i = start; i < end && i < bytes.length; i++) {
    out += String.fromCharCode(bytes[i] ?? 0);
  }
  return out;
}

/** Detecta JPEG, PNG o WebP por magic bytes; SVG y cualquier otro → null. */
export function detectImage(bytes: Uint8Array): DetectedImage | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return { ext: 'jpg', mime: 'image/jpeg' };
  }
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return { ext: 'png', mime: 'image/png' };
  }
  if (bytes.length >= 12 && ascii(bytes, 0, 4) === 'RIFF' && ascii(bytes, 8, 12) === 'WEBP') {
    return { ext: 'webp', mime: 'image/webp' };
  }
  return null;
}

export interface DetectedAudio {
  ext: 'mp3' | 'ogg' | 'wav' | 'm4a';
  mime: string;
  extensions: string[];
}

/** Detecta MP3, OGG, WAV o M4A por magic bytes. */
export function detectAudio(bytes: Uint8Array): DetectedAudio | null {
  if (bytes.length >= 4 && ascii(bytes, 0, 4) === 'OggS') {
    return { ext: 'ogg', mime: 'audio/ogg', extensions: ['.ogg', '.oga'] };
  }
  if (bytes.length >= 12 && ascii(bytes, 0, 4) === 'RIFF' && ascii(bytes, 8, 12) === 'WAVE') {
    return { ext: 'wav', mime: 'audio/wav', extensions: ['.wav'] };
  }
  if (bytes.length >= 12 && ascii(bytes, 4, 8) === 'ftyp') {
    return { ext: 'm4a', mime: 'audio/mp4', extensions: ['.m4a', '.mp4'] };
  }
  if (
    bytes.length >= 3 &&
    ((bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33) ||
      (bytes[0] === 0xff && ((bytes[1] ?? 0) & 0xe0) === 0xe0))
  ) {
    return { ext: 'mp3', mime: 'audio/mpeg', extensions: ['.mp3'] };
  }
  return null;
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

/** Portada SVG determinista (misma canción → mismo SVG), XML escapado. */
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
    gridLines.push(
      `<line x1="${x}" y1="0" x2="${x}" y2="600" stroke="${palette.dim}" stroke-width="1" opacity="0.35"/>`,
    );
    gridLines.push(
      `<line x1="0" y1="${y}" x2="600" y2="${y}" stroke="${palette.dim}" stroke-width="1" opacity="0.35"/>`,
    );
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

/* ------------------------------ subida ----------------------------------- */

export interface UploadFileInput {
  bytes: Uint8Array;
  originalName?: string;
  mime?: string;
}

export interface CreateSongInput {
  file: { bytes: Uint8Array; originalName: string; mime?: string };
  title: string;
  genre: string;
  description?: string;
  tags?: string[];
  cover?: UploadFileInput | null;
  audio?: UploadFileInput | null;
  now?: Date;
}

export interface CreatedSong {
  id: string;
  slug: string;
  title: string;
}

function extnameLower(name: string | undefined): string {
  if (typeof name !== 'string' || name.trim() === '') return '';
  const ext = path.extname(name.trim()).toLowerCase();
  return ext === '.' ? '' : ext;
}

function normalizeTags(rawTags: string[] | undefined): string[] {
  if (rawTags === undefined) return [];
  if (!Array.isArray(rawTags)) {
    throw new HttpError(422, 'Las etiquetas no son válidas', 'INVALID_TAGS');
  }
  const out: string[] = [];
  for (const raw of rawTags) {
    if (typeof raw !== 'string') {
      throw new HttpError(422, 'Las etiquetas no son válidas', 'INVALID_TAGS');
    }
    const tag = raw.trim().replace(/^#+/, '').trim();
    if (tag === '') {
      throw new HttpError(422, 'Las etiquetas no pueden estar vacías', 'INVALID_TAGS');
    }
    if (CONTROL_CHARS_RE.test(tag)) {
      throw new HttpError(422, 'Las etiquetas contienen caracteres no permitidos', 'INVALID_TAGS');
    }
    if (Array.from(tag).length > MAX_TAG_LENGTH) {
      throw new HttpError(
        422,
        `Cada etiqueta puede tener como máximo ${MAX_TAG_LENGTH} caracteres`,
        'INVALID_TAGS',
      );
    }
    out.push(tag);
  }
  if (out.length > MAX_TAGS) {
    throw new HttpError(422, `Se permiten como máximo ${MAX_TAGS} etiquetas`, 'INVALID_TAGS');
  }
  return out;
}

interface PreparedCover {
  keySuffix: string;
  bytes: Uint8Array;
  contentType: string;
}

async function prepareCover(cover: UploadFileInput): Promise<PreparedCover> {
  if (cover.bytes.length > MAX_COVER_BYTES) {
    throw new HttpError(413, 'La portada no puede superar los 3 MB', 'FILE_TOO_LARGE');
  }
  const detected = detectImage(cover.bytes);
  if (!detected) {
    throw new HttpError(
      400,
      'La portada debe ser JPEG, PNG o WebP (SVG no permitido)',
      'INVALID_COVER',
    );
  }
  const ext = extnameLower(cover.originalName);
  if (ext) {
    const allowed = detected.ext === 'jpg' ? ['.jpg', '.jpeg'] : [`.${detected.ext}`];
    if (!allowed.includes(ext)) {
      throw new HttpError(
        400,
        'La extensión de la portada no coincide con su contenido',
        'INVALID_COVER',
      );
    }
  }
  if (typeof cover.mime === 'string' && cover.mime.trim() !== '') {
    const mime = cover.mime.trim().toLowerCase();
    const allowed =
      mime === 'image/jpeg' ||
      mime === 'image/png' ||
      mime === 'image/webp' ||
      mime === 'application/octet-stream';
    if (!allowed) {
      throw new HttpError(
        400,
        'La portada debe ser JPEG, PNG o WebP (SVG no permitido)',
        'INVALID_COVER',
      );
    }
  }
  let output: Buffer;
  try {
    const pipeline = sharp(cover.bytes, {
      limitInputPixels: MAX_COVER_INPUT_PIXELS,
      animated: false,
    }).rotate();
    const meta = await pipeline.metadata();
    if (!meta.width || !meta.height) {
      throw new Error('imagen sin dimensiones');
    }
    if (Math.min(meta.width, meta.height) < MIN_COVER_DIMENSION) {
      throw new HttpError(
        400,
        `La portada debe medir al menos ${MIN_COVER_DIMENSION}×${MIN_COVER_DIMENSION} px`,
        'INVALID_COVER',
      );
    }
    output = await pipeline
      .resize({
        width: MAX_COVER_DIMENSION,
        height: MAX_COVER_DIMENSION,
        fit: 'cover',
        position: 'centre',
        withoutEnlargement: true,
      })
      .webp({ quality: COVER_WEBP_QUALITY, effort: COVER_WEBP_EFFORT })
      .toBuffer();
  } catch (err) {
    if (err instanceof HttpError) throw err;
    throw new HttpError(
      400,
      'La portada no es una imagen válida o supera el límite de píxeles permitido',
      'INVALID_COVER',
    );
  }
  return { keySuffix: 'webp', bytes: new Uint8Array(output), contentType: 'image/webp' };
}

function prepareAudio(audio: UploadFileInput): PreparedCover {
  if (audio.bytes.length > MAX_AUDIO_BYTES) {
    throw new HttpError(413, 'El audio no puede superar los 15 MB', 'FILE_TOO_LARGE');
  }
  const detected = detectAudio(audio.bytes);
  if (!detected) {
    throw new HttpError(
      400,
      'El audio debe ser MP3, OGG, WAV o M4A',
      'INVALID_AUDIO',
    );
  }
  const ext = extnameLower(audio.originalName);
  if (ext && !detected.extensions.includes(ext)) {
    throw new HttpError(
      400,
      'La extensión del audio no coincide con su contenido',
      'INVALID_AUDIO',
    );
  }
  if (typeof audio.mime === 'string' && audio.mime.trim() !== '') {
    const mime = audio.mime.trim().toLowerCase();
    const allowed =
      mime.startsWith('audio/') ||
      mime === 'application/ogg' ||
      mime === 'application/octet-stream';
    if (!allowed) {
      throw new HttpError(400, 'El tipo MIME del audio no es válido', 'INVALID_AUDIO');
    }
  }
  return { keySuffix: detected.ext, bytes: audio.bytes, contentType: detected.mime };
}

export async function createSongFromUpload(
  db: Db,
  storage: ObjectStorage,
  userId: string,
  input: CreateSongInput,
): Promise<CreatedSong> {
  const file = input.file;
  if (!file || !(file.bytes instanceof Uint8Array)) {
    throw new HttpError(400, 'Falta el archivo .sloopsong', 'FILE_REQUIRED');
  }
  if (extnameLower(file.originalName) !== '.sloopsong') {
    throw new HttpError(400, 'El archivo debe tener extensión .sloopsong', 'INVALID_FILE_TYPE');
  }
  if (file.bytes.length > MAX_SLOOPSONG_BYTES) {
    throw new HttpError(413, 'El archivo .sloopsong supera los 6 MB', 'FILE_TOO_LARGE');
  }

  let parsed;
  try {
    parsed = parseSloopSong(Buffer.from(file.bytes));
  } catch (err) {
    if (err instanceof SloopError) {
      throw new HttpError(err.status, err.message, err.code);
    }
    throw err;
  }
  const project = parsed.project;

  const title = typeof input.title === 'string' ? input.title.trim() : '';
  const titleLength = Array.from(title).length;
  if (titleLength < MIN_TITLE_LENGTH || titleLength > MAX_TITLE_LENGTH) {
    throw new HttpError(
      422,
      `El título debe tener entre ${MIN_TITLE_LENGTH} y ${MAX_TITLE_LENGTH} caracteres`,
      'INVALID_TITLE',
    );
  }

  const genre = typeof input.genre === 'string' ? input.genre.trim() : '';
  if (!(GENRES as readonly string[]).includes(genre)) {
    throw new HttpError(422, 'El género no es válido', 'INVALID_GENRE');
  }

  const description =
    typeof input.description === 'string' ? input.description.trim() : '';
  if (Array.from(description).length > MAX_DESCRIPTION_LENGTH) {
    throw new HttpError(
      422,
      `La descripción no puede superar los ${MAX_DESCRIPTION_LENGTH} caracteres`,
      'INVALID_DESCRIPTION',
    );
  }

  const tags = normalizeTags(input.tags);

  const preparedCover: PreparedCover = input.cover
    ? await prepareCover(input.cover)
    : {
        keySuffix: 'svg',
        bytes: new Uint8Array(Buffer.from(renderCoverSvg({ title, genre }), 'utf8')),
        contentType: 'image/svg+xml',
      };
  const preparedAudio = input.audio ? prepareAudio(input.audio) : null;

  const id = crypto.randomUUID();
  const slug = await uniqueSlug(db, title);
  const songKey = `songs/${id}.sloopsong`;
  const coverKey = `covers/${id}.${preparedCover.keySuffix}`;
  const audioKey = preparedAudio ? `audio/${id}.${preparedAudio.keySuffix}` : null;

  const toWrite: { key: string; bytes: Uint8Array; contentType: string }[] = [
    { key: songKey, bytes: file.bytes, contentType: 'application/octet-stream' },
    { key: coverKey, bytes: preparedCover.bytes, contentType: preparedCover.contentType },
  ];
  if (preparedAudio && audioKey) {
    toWrite.push({
      key: audioKey,
      bytes: preparedAudio.bytes,
      contentType: preparedAudio.contentType,
    });
  }

  const written: string[] = [];
  const cleanup = async (): Promise<void> => {
    for (const key of written) {
      try {
        await storage.delete(key);
      } catch {
        /* limpieza de mejor esfuerzo */
      }
    }
  };

  try {
    for (const item of toWrite) {
      await storage.put(item.key, item.bytes, item.contentType);
      written.push(item.key);
    }

    const fileSha256 = sha256Hex(file.bytes);
    const coverUrl = publicUrl(coverKey);
    const audioUrl = audioKey ? publicUrl(audioKey) : null;
    const createdAt = input.now ?? new Date();

    await db.transaction(async (tx) => {
      await tx.query(
        `INSERT INTO public.songs (
           id, slug, title, creator_id, genre, description, tags, bpm, musical_key,
           duration_sec, firmware, format_version, sections, tracks, pattern_length,
           file_url, file_bytes, file_crc, file_sha256, cover_url, audio_url, created_at
         ) VALUES (
           $1, $2, $3, $4, $5, $6, $7::text[], $8, $9,
           $10, $11, $12, $13::jsonb, $14::jsonb, $15,
           $16, $17, $18, $19, $20, $21, $22
         )`,
        [
          id,
          slug,
          title,
          userId,
          genre,
          description,
          toPgTextArray(tags),
          project.bpm,
          project.key,
          project.durationSec,
          project.firmware || 'DESCONOCIDO',
          project.formatVersion,
          JSON.stringify(project.sections),
          JSON.stringify(project.tracks),
          project.patternLength,
          `/api/songs/${slug}/download`,
          file.bytes.length,
          project.crc32,
          fileSha256,
          coverUrl,
          audioUrl,
          createdAt,
        ],
      );
    });
  } catch (err) {
    await cleanup();
    throw err;
  }

  return { id, slug, title };
}

/* ------------------------------ descarga --------------------------------- */

export interface ResolvedDownload {
  bytes: Uint8Array;
  sha256: string | null;
  fileBytes: number;
}

interface DownloadRow {
  id: string;
  slug: string;
  file_url: string;
  file_bytes: number | null;
  file_sha256: string | null;
}

export async function resolveDownload(
  db: Db,
  storage: ObjectStorage,
  slug: string,
): Promise<ResolvedDownload | null> {
  if (typeof slug !== 'string' || !SLUG_RE.test(slug)) return null;
  const row = await db.one<DownloadRow>(
    `SELECT id::text AS id, slug, file_url, file_bytes, file_sha256
       FROM public.songs WHERE slug = $1`,
    [slug],
  );
  if (!row) return null;

  if (SEED_URL_RE.test(row.file_url)) {
    const seedsDir = path.resolve(process.cwd(), 'public', 'seeds');
    const filename = row.file_url.slice('/seeds/'.length);
    const abs = path.resolve(seedsDir, filename);
    if (!abs.startsWith(seedsDir + path.sep)) return null;
    let buf: Buffer;
    try {
      buf = fs.readFileSync(abs);
    } catch (err) {
      if (
        typeof err === 'object' &&
        err !== null &&
        'code' in err &&
        (err as { code?: unknown }).code === 'ENOENT'
      ) {
        return null;
      }
      throw err;
    }
    const bytes = new Uint8Array(buf);
    return {
      bytes,
      sha256: row.file_sha256 || sha256Hex(bytes),
      fileBytes: bytes.length,
    };
  }

  const stored = await storage.get(`songs/${row.id}.sloopsong`);
  if (!stored) return null;
  const bytes = stored.bytes;
  return {
    bytes,
    sha256: row.file_sha256 || sha256Hex(bytes),
    fileBytes: bytes.length,
  };
}
