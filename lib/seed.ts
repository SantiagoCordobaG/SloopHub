/**
 * Siembra de datos demo desde `public/seed-manifest.json` + parser
 * `.sloopsong`. Lo usan `scripts/db.ts` y los tests (mismo módulo).
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { countRows, type SeedCounts } from './counts';
import type { Db } from './db';
import { parseSloopSong } from './sloopsong';

export interface ManifestUser {
  username: string;
  displayName: string;
  bio: string;
  createdAt: string;
}

export interface ManifestSong {
  slug: string;
  title: string;
  genre: string;
  bpm: number;
  firmware: string;
  creator: string;
  description: string;
  tags: string[];
  createdAt: string;
  file: string;
  cover: string;
  audio: string;
  durationSec: number;
  real: boolean;
  likes: string[];
}

export interface ManifestLike {
  username: string;
  slug: string;
  createdAt: string;
}

export interface ManifestList {
  owner: string;
  name: string;
  isPublic: boolean;
  description: string;
  createdAt: string;
  updatedAt: string;
  songs: string[];
}

export interface SeedManifest {
  users: ManifestUser[];
  songs: ManifestSong[];
  likes: ManifestLike[];
  lists: ManifestList[];
}


/** UUID determinista (MD5 con formato 8-4-4-4-12). */
export function deterministicUuid(seed: string): string {
  const h = crypto.createHash('md5').update(seed).digest('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20, 32)}`;
}

export function profileId(username: string): string {
  return deterministicUuid(`sloophub:profile:${username}`);
}

export function songId(slug: string): string {
  return deterministicUuid(`sloophub:song:${slug}`);
}

export function listId(owner: string, name: string): string {
  return deterministicUuid(`sloophub:list:${owner}:${name}`);
}

function toPublicUrl(storedPath: string): string {
  const cleaned = storedPath.replace(/^public\//, '').replace(/^\/+/, '');
  return `/${cleaned}`;
}

function toPgTextArray(values: string[]): string {
  const escaped = values.map((v) => `"${v.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`);
  return `{${escaped.join(',')}}`;
}

export function loadManifest(publicDir = path.join(process.cwd(), 'public')): SeedManifest {
  const manifestPath = path.join(publicDir, 'seed-manifest.json');
  if (!fs.existsSync(manifestPath)) {
    throw new Error(
      `No existe ${manifestPath}. Genera antes los assets con scripts/build_seed_assets.py`,
    );
  }
  return JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as SeedManifest;
}

export async function seedDatabase(
  db: Db,
  options: { publicDir?: string; manifest?: SeedManifest } = {},
): Promise<SeedCounts> {
  const publicDir = options.publicDir ?? path.join(process.cwd(), 'public');
  const manifest = options.manifest ?? loadManifest(publicDir);

  await db.exec(
    'TRUNCATE TABLE public.list_songs, public.lists, public.likes, public.songs, public.profiles CASCADE',
  );

  const userIds = new Map<string, string>();
  const songIds = new Map<string, string>();

  await db.transaction(async (tx) => {
    for (const user of manifest.users) {
      const id = profileId(user.username);
      userIds.set(user.username, id);
      await tx.query(
        `INSERT INTO public.profiles (id, username, display_name, avatar_seed, bio, created_at)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [id, user.username, user.displayName, user.username, user.bio, user.createdAt],
      );
    }

    for (const song of manifest.songs) {
      const ownerId = userIds.get(song.creator);
      if (!ownerId) throw new Error(`Creador desconocido en el manifiesto: ${song.creator}`);
      const fileRel = song.file.replace(/^public\//, '');
      const fileAbs = path.join(publicDir, fileRel);
      if (!fs.existsSync(fileAbs)) {
        throw new Error(`Falta el asset de la canción ${song.slug}: ${fileAbs}`);
      }
      const fileBuf = fs.readFileSync(fileAbs);
      const parsed = parseSloopSong(fileBuf);
      const project = parsed.project;
      const fileSha256 = crypto.createHash('sha256').update(fileBuf).digest('hex');
      const id = songId(song.slug);
      songIds.set(song.slug, id);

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
          song.slug,
          song.title,
          ownerId,
          song.genre,
          song.description,
          toPgTextArray(song.tags),
          project.bpm,
          project.key,
          project.durationSec,
          song.firmware || project.firmware,
          project.formatVersion,
          JSON.stringify(project.sections),
          JSON.stringify(project.tracks),
          project.patternLength,
          toPublicUrl(song.file),
          fileBuf.length,
          project.crc32,
          fileSha256,
          song.cover ? toPublicUrl(song.cover) : null,
          song.audio ? toPublicUrl(song.audio) : null,
          song.createdAt,
        ],
      );
    }

    for (const like of manifest.likes) {
      const userId = userIds.get(like.username);
      const sId = songIds.get(like.slug);
      if (!userId || !sId) {
        throw new Error(`Like con usuario o canción desconocidos: ${like.username} → ${like.slug}`);
      }
      await tx.query(
        `INSERT INTO public.likes (user_id, song_id, created_at) VALUES ($1, $2, $3)
         ON CONFLICT (user_id, song_id) DO NOTHING`,
        [userId, sId, like.createdAt],
      );
    }

    for (const list of manifest.lists) {
      const ownerId = userIds.get(list.owner);
      if (!ownerId) throw new Error(`Dueño de lista desconocido: ${list.owner}`);
      const id = listId(list.owner, list.name);
      await tx.query(
        `INSERT INTO public.lists (id, user_id, name, description, is_public, created_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [id, ownerId, list.name, list.description, list.isPublic, list.createdAt, list.updatedAt],
      );
      for (const [idx, slug] of list.songs.entries()) {
        const sId = songIds.get(slug);
        if (!sId) throw new Error(`Canción de lista desconocida: ${slug}`);
        const addedAt = new Date(
          new Date(list.createdAt).getTime() + (idx + 1) * 3_600_000,
        ).toISOString();
        await tx.query(
          `INSERT INTO public.list_songs (list_id, song_id, added_at) VALUES ($1, $2, $3)`,
          [id, sId, addedAt],
        );
      }
    }
  });

  return countRows(db);
}

export { countRows, type SeedCounts } from './counts';
