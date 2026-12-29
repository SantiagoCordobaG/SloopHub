import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { createPgliteDb, type Db } from '../lib/db';
import { migrate } from '../lib/migrate';
import { countRows } from '../lib/counts';
import { listId, seedDatabase } from '../lib/seed';
import {
  escapeLike,
  getExplore,
  getLibraryFacets,
  getProfile,
  getPublicListById,
  getPublicLists,
  getSongBySlug,
  listSongs,
} from '../lib/queries';

let db: Db;

before(async () => {
  db = await createPgliteDb(':memory:');
  await migrate(db);
  // La migración debe ser idempotente (se re-aplica sin error).
  await migrate(db);
  await seedDatabase(db);
});

after(async () => {
  await db.close();
});

const slugs = (items: { slug: string }[]): string[] => items.map((s) => s.slug).sort();

test('seed: conteos 12 canciones, 8 perfiles, 53 likes, 3 listas (2 públicas), 13 en listas', async () => {
  const counts = await countRows(db);
  assert.deepEqual(counts, {
    profiles: 8,
    songs: 12,
    likes: 53,
    lists: 3,
    publicLists: 2,
    listSongs: 13,
  });
});

test('migración: RLS activo en las 5 tablas y 5 políticas de solo lectura', async () => {
  const tables = await db.query<{ relname: string; relrowsecurity: boolean }>(
    `SELECT c.relname, c.relrowsecurity
     FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
     WHERE n.nspname = 'public' AND c.relkind = 'r'
       AND c.relname IN ('profiles', 'songs', 'likes', 'lists', 'list_songs')
     ORDER BY c.relname`,
  );
  assert.equal(tables.length, 5);
  assert.ok(tables.every((t) => t.relrowsecurity));
  const policies = await db.query<{ policyname: string; cmd: string }>(
    `SELECT policyname, cmd FROM pg_policies WHERE schemaname = 'public'`,
  );
  assert.equal(policies.length, 5);
  assert.ok(policies.every((p) => p.cmd === 'SELECT'));
});

test('listSongs: búsqueda "Techno" devuelve Techno01 y Rumble Machine', async () => {
  const res = await listSongs(db, { q: 'Techno' });
  assert.equal(res.total, 2);
  assert.deepEqual(slugs(res.items), ['rumble-machine', 'techno01']);
  assert.deepEqual(res.items.map((s) => s.title).sort(), ['Rumble Machine', 'Techno01']);
  assert.equal(res.genres.length, 8);
  assert.ok(res.firmwares.includes('FELUCCA SLOOP 2.8.5'));
});

test('listSongs: búsqueda en creador, descripción y tags; comodines escapados', async () => {
  const byCreator = await listSongs(db, { q: 'santi_c' });
  assert.equal(byCreator.total, 2);
  const byTag = await listSongs(db, { q: 'hardware' });
  assert.deepEqual(slugs(byTag.items), ['techno01']);
  const byDescription = await listSongs(db, { q: 'bajo ANALOG' });
  assert.deepEqual(slugs(byDescription.items), ['techno01']);

  // % y _ deben tratarse como literales, no como comodines.
  assert.equal((await listSongs(db, { q: '%' })).total, 0);
  // Con `_` como comodín, "techno_01" casaría con "Techno01"; como literal, no.
  assert.equal((await listSongs(db, { q: 'techno_01' })).total, 0);
  assert.equal((await listSongs(db, { q: 'techno01' })).total, 1);
  // Todos los usernames demo contienen "_" literal, así que "_" sí casa con sus 12 canciones.
  assert.equal((await listSongs(db, { q: '_' })).total, 12);
  assert.equal(escapeLike('50%_a\\b'), '50\\%\\_a\\\\b');
});

test('listSongs: filtro de género Techno = 2', async () => {
  const res = await listSongs(db, { genre: 'Techno' });
  assert.equal(res.total, 2);
  assert.deepEqual(slugs(res.items), ['rumble-machine', 'techno01']);
});

test('listSongs: filtros BPM, firmware y hasAudio', async () => {
  const fast = await listSongs(db, { bpmMin: 130 });
  assert.equal(fast.total, 3);
  assert.deepEqual(slugs(fast.items), ['dreamline', 'rumble-machine', 'techno01']);

  const mid = await listSongs(db, { bpmMin: 100, bpmMax: 120 });
  assert.equal(mid.total, 3);
  assert.deepEqual(slugs(mid.items), ['afterglow', 'bloom-sequence', 'night-drive']);

  const firmware = await listSongs(db, { firmware: 'FELUCCA SLOOP 2.8.5' });
  assert.equal(firmware.total, 3);

  const withAudio = await listSongs(db, { hasAudio: true });
  assert.equal(withAudio.total, 12);
  assert.ok(withAudio.items.every((s) => s.hasAudio && s.audioUrl !== null));
  const withoutAudio = await listSongs(db, { hasAudio: false });
  assert.equal(withoutAudio.total, 0);
});

test('listSongs: orden popular/newest, paginación y límite máximo 60', async () => {
  const popular = await listSongs(db, { sort: 'popular' });
  assert.equal(popular.items[0]?.slug, 'afterglow');
  assert.equal(popular.items[1]?.slug, 'techno01');
  const likes = popular.items.map((s) => s.likes);
  assert.deepEqual(likes, [...likes].sort((a, b) => b - a));

  const newest = await listSongs(db, { sort: 'newest' });
  assert.equal(newest.items[0]?.slug, 'techno01');
  assert.equal(newest.items[1]?.slug, 'neon-circuit');

  const paged = await listSongs(db, { sort: 'newest', limit: 100, offset: 10 });
  assert.equal(paged.total, 12);
  assert.equal(paged.items.length, 2);

  const clamped = await listSongs(db, { limit: 1000 });
  assert.equal(clamped.items.length, 12);
});

test('getSongBySlug: ficha techno01 con BPM, secciones, pistas, likes y creador', async () => {
  const res = await getSongBySlug(db, 'techno01');
  assert.ok(res);
  const { song, related } = res;
  assert.equal(song.slug, 'techno01');
  assert.equal(song.title, 'Techno01');
  assert.equal(song.bpm, 132);
  assert.equal(song.key, 'E Min');
  assert.equal(song.durationSec, 29.09);
  assert.equal(song.formatVersion, 1);
  assert.equal(song.patternLength, 64);
  assert.equal(song.sections.length, 4);
  assert.deepEqual(song.sections.map((s) => s.name), ['A', 'B', 'C', 'D']);
  assert.equal(song.tracks.length, 4);
  assert.deepEqual(
    song.tracks.map((t) => t.name),
    ['ANALOG', 'GRAIN', 'SAMPLE', 'DRUMS'],
  );
  assert.equal(song.likes, 5);
  assert.equal(song.hasAudio, true);
  assert.equal(song.audioUrl, '/audio/techno01.mp3');
  assert.equal(song.coverUrl, '/covers/techno01.webp');
  assert.equal(song.downloadUrl, '/api/songs/techno01/download');
  assert.deepEqual(song.creator, {
    username: 'santi_c',
    displayName: 'Santiago Cárdenas',
    avatarSeed: 'santi_c',
  });
  assert.equal(song.creatorTotalLikes, 9);
  assert.equal(song.creatorSongCount, 2);
  assert.deepEqual(song.publicLists.map((l) => l.name).sort(), ['Techno']);
  assert.ok(song.publicLists.every((l) => l.name !== 'Quiero hacerlas'));
  assert.equal(song.tags.includes('hardware'), true);
  assert.ok(song.description.length > 0);

  assert.equal(related.length, 1);
  assert.equal(related[0]?.slug, 'rumble-machine');

  assert.equal(await getSongBySlug(db, 'no-existe'), null);
});

test('seed techno01: file_sha256 real, file_bytes 5376 y copia exacta del archivo del usuario', async () => {
  const row = await db.one<{ file_sha256: string; file_bytes: number; file_crc: number }>(
    `SELECT file_sha256, file_bytes, file_crc FROM public.songs WHERE slug = 'techno01'`,
  );
  assert.ok(row);
  assert.equal(row.file_sha256, 'fd765720688b6a66086004ace5632c5de6a8f8e2acebac02f988c6561ae7150f');
  assert.equal(Number(row.file_bytes), 5376);
  assert.equal(Number(row.file_crc), 2476984695);

  const publicSeed = fs.readFileSync(path.join(process.cwd(), 'public', 'seeds', 'techno01.sloopsong'));
  const rootSeed = fs.readFileSync(path.join(process.cwd(), 'techno01.sloopsong'));
  const digest = (buf: Buffer): string => crypto.createHash('sha256').update(buf).digest('hex');
  assert.equal(digest(publicSeed), 'fd765720688b6a66086004ace5632c5de6a8f8e2acebac02f988c6561ae7150f');
  assert.equal(publicSeed.equals(rootSeed), true);
  assert.equal(publicSeed.length, 5376);

  // El downloadUrl de cualquier canción apunta a la ruta API.
  const detail = await getSongBySlug(db, 'techno01');
  assert.equal(detail?.song.downloadUrl, '/api/songs/techno01/download');
});

test('listas públicas: solo 2 (la privada no sale) con collage y conteos', async () => {
  const lists = await getPublicLists(db);
  assert.equal(lists.length, 2);
  const names = lists.map((l) => l.name).sort();
  assert.deepEqual(names, ['Para cover', 'Techno']);
  assert.ok(lists.every((l) => l.isPublic === true));
  assert.ok(lists.every((l) => l.username === 'santi_c'));
  const techno = lists.find((l) => l.name === 'Techno');
  assert.ok(techno);
  assert.equal(techno.songCount, 3);
  assert.equal(techno.covers.length, 3);
  assert.ok(techno.covers.every((c) => c.startsWith('/covers/')));
  const cover = lists.find((l) => l.name === 'Para cover');
  assert.ok(cover);
  assert.equal(cover.songCount, 5);
  assert.equal(cover.covers.length, 4);

  assert.equal(lists.some((l) => l.name === 'Quiero hacerlas'), false);
});

test('getPublicListById: lista pública con canciones; privada o inválida → null', async () => {
  const privateId = listId('santi_c', 'Quiero hacerlas');
  assert.equal(await getPublicListById(db, privateId), null);
  assert.equal(await getPublicListById(db, 'no-es-un-uuid'), null);
  assert.equal(
    await getPublicListById(db, '00000000-0000-0000-0000-000000000000'),
    null,
  );

  const publicId = listId('santi_c', 'Techno');
  const detail = await getPublicListById(db, publicId);
  assert.ok(detail);
  assert.equal(detail.list.name, 'Techno');
  assert.equal(detail.list.isPublic, true);
  assert.equal(detail.list.songCount, 3);
  assert.equal(detail.songs.length, 3);
  assert.ok(detail.songs.every((s) => s.slug !== undefined));
});

test('getProfile: santi_c con 9 likes totales, 2 canciones y 2 listas públicas', async () => {
  const profile = await getProfile(db, 'santi_c');
  assert.ok(profile);
  assert.equal(profile.user.username, 'santi_c');
  assert.equal(profile.user.displayName, 'Santiago Cárdenas');
  assert.equal(profile.user.avatarSeed, 'santi_c');
  assert.equal(profile.user.totalLikes, 9);
  assert.equal(profile.user.songCount, 2);
  assert.equal(profile.songs.length, 2);
  assert.deepEqual(slugs(profile.songs), ['cali-dusk', 'techno01']);
  assert.equal(profile.lists.length, 2);
  assert.deepEqual(profile.lists.map((l) => l.name).sort(), ['Para cover', 'Techno']);
  assert.equal(profile.lists.some((l) => l.name === 'Quiero hacerlas'), false);

  assert.equal(await getProfile(db, 'usuario_inexistente'), null);
  assert.equal(await getProfile(db, 'no valido!'), null);
});

test('getExplore: tendencias 6, novedades 6, géneros con conteo y creadores', async () => {
  const explore = await getExplore(db);
  assert.equal(explore.trending.length, 6);
  assert.equal(explore.trending[0]?.slug, 'afterglow');
  assert.equal(explore.newest.length, 6);
  assert.equal(explore.newest[0]?.slug, 'techno01');

  assert.equal(explore.genres.length, 8);
  assert.equal(
    explore.genres.reduce((sum, g) => sum + g.count, 0),
    12,
  );
  const techno = explore.genres.find((g) => g.name === 'Techno');
  assert.equal(techno?.count, 2);

  assert.equal(explore.creators.length, 8);
  const santi = explore.creators.find((c) => c.username === 'santi_c');
  assert.ok(santi);
  assert.equal(santi.totalLikes, 9);
  assert.equal(santi.songCount, 2);
  assert.equal(santi.displayName, 'Santiago Cárdenas');
  assert.equal(santi.avatarSeed, 'santi_c');
});

test('getLibraryFacets: géneros, firmwares y rango de BPM', async () => {
  const facets = await getLibraryFacets(db);
  assert.equal(facets.genres.length, 8);
  assert.equal(facets.firmwares.length, 9);
  assert.equal(facets.bpmMin, 80);
  assert.equal(facets.bpmMax, 140);
});
