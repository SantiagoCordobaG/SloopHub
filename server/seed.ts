/**
 * Siembra la base de datos con los datos demo de SloopHub.
 *
 *   npm run db:reset   → recrea la BD (borra sloophub.db y lo vuelve a llenar)
 *   tsx server/seed.ts → siembra solo si la BD está vacía (idempotente)
 *
 * Los assets (public/seeds, covers, audio y seed-manifest.json) los genera
 * scripts/build_seed_assets.py.
 */
import fs from 'node:fs';
import path from 'node:path';
import { buildConfig } from './config.js';
import { openDatabase, type DB } from './db.js';
import { avatarSeedFor, hashPasswordSync } from './auth.js';
import { parseSloopSong } from './sloopsong.js';

interface ManifestUser {
  username: string;
  displayName: string;
  bio: string;
  createdAt: string;
}

interface ManifestSong {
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

interface ManifestLike {
  username: string;
  slug: string;
  createdAt: string;
}

interface ManifestList {
  owner: string;
  name: string;
  isPublic: boolean;
  description: string;
  createdAt: string;
  updatedAt: string;
  songs: string[];
}

interface Manifest {
  demoPassword: string;
  users: ManifestUser[];
  songs: ManifestSong[];
  likes: ManifestLike[];
  lists: ManifestList[];
}

function removeDbFiles(dbPath: string): void {
  for (const suffix of ['', '-wal', '-shm']) {
    const f = `${dbPath}${suffix}`;
    if (fs.existsSync(f)) fs.unlinkSync(f);
  }
}

function seed(db: DB, manifest: Manifest, publicDir: string): void {
  const now = new Date().toISOString();

  const insertUser = db.prepare(
    'INSERT INTO users (username, display_name, password_hash, bio, avatar_seed, created_at) VALUES (?, ?, ?, ?, ?, ?)',
  );
  const insertSong = db.prepare(
    `INSERT INTO songs (user_id, title, genre, description, tags_json, bpm, musical_key, duration_sec,
       firmware, format_version, file_path, file_bytes, cover_path, audio_path, sections_json,
       tracks_json, pattern_length, order_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  );
  const insertLike = db.prepare(
    'INSERT OR IGNORE INTO likes (user_id, song_id, created_at) VALUES (?, ?, ?)',
  );
  const insertList = db.prepare(
    'INSERT INTO lists (user_id, name, description, is_public, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)',
  );
  const insertListSong = db.prepare(
    'INSERT OR IGNORE INTO list_songs (list_id, song_id, added_at) VALUES (?, ?, ?)',
  );

  const run = db.transaction(() => {
    const userIds = new Map<string, number>();
    for (const user of manifest.users) {
      const info = insertUser.run(
        user.username,
        user.displayName,
        hashPasswordSync(manifest.demoPassword),
        user.bio,
        avatarSeedFor(user.username),
        user.createdAt,
      );
      userIds.set(user.username, Number(info.lastInsertRowid));
    }

    const songIds = new Map<string, number>();
    for (const song of manifest.songs) {
      const fileAbs = path.join(publicDir, song.file.replace(/^public\//, ''));
      if (!fs.existsSync(fileAbs)) {
        throw new Error(`Falta el asset de la canción ${song.slug}: ${fileAbs}`);
      }
      const parsed = parseSloopSong(fs.readFileSync(fileAbs));
      const project = parsed.project;
      const ownerId = userIds.get(song.creator);
      if (!ownerId) throw new Error(`Creador desconocido en el manifiesto: ${song.creator}`);
      const info = insertSong.run(
        ownerId,
        song.title,
        song.genre,
        song.description,
        JSON.stringify(song.tags),
        project.bpm,
        project.key,
        project.durationSec,
        song.firmware || project.firmware,
        project.formatVersion,
        song.file,
        fs.statSync(fileAbs).size,
        song.cover,
        song.audio,
        JSON.stringify(project.sections),
        JSON.stringify(project.tracks),
        project.patternLength,
        JSON.stringify({ loop: project.loop }),
        song.createdAt,
      );
      songIds.set(song.slug, Number(info.lastInsertRowid));
    }

    for (const like of manifest.likes) {
      const userId = userIds.get(like.username);
      const songId = songIds.get(like.slug);
      if (userId && songId) insertLike.run(userId, songId, like.createdAt);
    }

    for (const list of manifest.lists) {
      const ownerId = userIds.get(list.owner);
      if (!ownerId) throw new Error(`Dueño desconocido en el manifiesto: ${list.owner}`);
      const info = insertList.run(
        ownerId,
        list.name,
        list.description,
        list.isPublic ? 1 : 0,
        list.createdAt,
        list.updatedAt,
      );
      const listId = Number(info.lastInsertRowid);
      list.songs.forEach((slug, idx) => {
        const songId = songIds.get(slug);
        if (songId) {
          const addedAt = new Date(
            new Date(list.createdAt).getTime() + (idx + 1) * 3600_000,
          ).toISOString();
          insertListSong.run(listId, songId, addedAt);
        }
      });
    }

    if (manifest.users.length === 0) {
      // Evita bases vacías sin fecha de referencia.
      void now;
    }
  });

  run();
}

function main(): void {
  const reset = process.argv.includes('--reset');
  const config = buildConfig();
  const manifestPath = path.join(config.publicDir, 'seed-manifest.json');
  if (!fs.existsSync(manifestPath)) {
    console.error(
      `No existe ${manifestPath}. Ejecuta primero: python3 scripts/build_seed_assets.py`,
    );
    process.exit(1);
  }
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as Manifest;

  if (reset) removeDbFiles(config.dbPath);
  const db = openDatabase(config.dbPath);

  try {
    const existing = (db.prepare('SELECT COUNT(*) AS c FROM users').get() as { c: number }).c;
    if (existing > 0 && !reset) {
      console.log(`[seed] la base ya tiene ${existing} usuarios; no se modifica (usa --reset para recrear).`);
      return;
    }
    if (existing > 0) {
      // --reset con la BD aún abierta: se vacían las tablas respetando las FK.
      db.pragma('foreign_keys = OFF');
      db.exec('DELETE FROM list_songs; DELETE FROM lists; DELETE FROM likes; DELETE FROM songs; DELETE FROM sessions; DELETE FROM users;');
      db.exec("DELETE FROM sqlite_sequence WHERE name IN ('users','songs','lists');");
      db.pragma('foreign_keys = ON');
    }
    seed(db, manifest, config.publicDir);

    const count = (sql: string) => (db.prepare(sql).get() as { c: number }).c;
    const songs = count('SELECT COUNT(*) AS c FROM songs');
    const users = count('SELECT COUNT(*) AS c FROM users');
    const likes = count('SELECT COUNT(*) AS c FROM likes');
    const lists = count('SELECT COUNT(*) AS c FROM lists');
    const listSongs = count('SELECT COUNT(*) AS c FROM list_songs');
    console.log(`[seed] base lista en ${config.dbPath}`);
    console.log(`[seed] canciones: ${songs} · usuarios: ${users} · likes: ${likes} · listas: ${lists} · canciones en listas: ${listSongs}`);
    console.log(`[seed] cuenta demo: santi_c / ${manifest.demoPassword}`);
  } finally {
    db.close();
  }
}

main();
