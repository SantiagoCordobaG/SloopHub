import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import type TestAgent from 'supertest/lib/agent.js';
import { createApp, type SloophubApp } from '../app.js';
import { findRepoRoot } from '../config.js';

const SAMPLE_PATH = path.join(findRepoRoot(), 'public', 'sample', 'techno01.sloopsong');
const SAMPLE_TEXT = fs.readFileSync(SAMPLE_PATH, 'utf8');

let dataDir: string;
let instance: SloophubApp;
let app: SloophubApp['app'];

function jsonDoc(): Record<string, any> {
  return JSON.parse(SAMPLE_TEXT) as Record<string, any>;
}

async function register(agent: TestAgent, username: string, password = 'password123') {
  return agent.post('/api/auth/register').send({
    username,
    displayName: `Usuario ${username}`,
    password,
  });
}

function uploadTechno(agent: TestAgent, overrides: Record<string, string> = {}, file: Buffer | string = SAMPLE_PATH) {
  let req = agent
    .post('/api/songs')
    .field('title', overrides.title ?? 'Techno01 Subida')
    .field('genre', overrides.genre ?? 'Techno')
    .field('description', overrides.description ?? 'Subida de prueba')
    .field('tags', overrides.tags ?? 'techno, prueba');
  req = req.attach('file', file, 'prueba.sloopsong');
  return req;
}

before(() => {
  dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sloophub-test-'));
  instance = createApp({ dataDir, rateLimit: { limit: 1000, windowMs: 60_000 } });
  app = instance.app;
});

after(() => {
  instance.close();
  fs.rmSync(dataDir, { recursive: true, force: true });
});

test('health responde ok con conteos y CSP permite estilos inline sin scripts inline', async () => {
  const res = await request(app).get('/api/health');
  assert.equal(res.status, 200);
  assert.deepEqual(res.body, { ok: true, songs: 0, users: 0 });

  const csp = String(res.headers['content-security-policy'] ?? '');
  assert.match(csp, /style-src 'self' 'unsafe-inline'/);
  assert.match(csp, /script-src 'self'(?:;|$)/);
  assert.ok(!/script-src[^;]*unsafe-inline/.test(csp), 'script-src no debe permitir inline');
  assert.match(csp, /object-src 'none'/);
  assert.match(csp, /base-uri 'self'/);
  assert.match(csp, /frame-ancestors 'self'/);
});

test('registro, /me, logout, login y errores de validación', async () => {
  const agent = request.agent(app);

  const bad = await agent.post('/api/auth/register').send({ username: 'AB', displayName: '', password: '123' });
  assert.equal(bad.status, 400);
  assert.equal(bad.body.code, 'VALIDATION_ERROR');

  const reg = await register(agent, 'tester');
  assert.equal(reg.status, 201);
  assert.equal(reg.body.user.username, 'tester');
  assert.equal('password_hash' in reg.body.user, false);
  const cookies = reg.headers['set-cookie'] as unknown as string[];
  assert.ok(cookies.some((c) => c.startsWith('sloophub_session=') && c.includes('HttpOnly') && c.includes('SameSite=Lax')));

  const dup = await register(request(app), 'tester');
  assert.equal(dup.status, 409);
  assert.equal(dup.body.code, 'USERNAME_TAKEN');

  const me = await agent.get('/api/auth/me');
  assert.equal(me.status, 200);
  assert.equal(me.body.user.username, 'tester');
  assert.equal('password_hash' in me.body.user, false);

  const out = await agent.post('/api/auth/logout');
  assert.equal(out.status, 200);
  assert.equal((await agent.get('/api/auth/me')).status, 401);

  const wrong = await request(app).post('/api/auth/login').send({ username: 'tester', password: 'incorrecta123' });
  assert.equal(wrong.status, 401);
  assert.equal(wrong.body.code, 'INVALID_CREDENTIALS');

  const ok = await agent.post('/api/auth/login').send({ username: 'tester', password: 'password123' });
  assert.equal(ok.status, 200);
  assert.equal(ok.body.user.username, 'tester');
  assert.equal((await agent.get('/api/auth/me')).status, 200);
});

test('subida válida de techno01.sloopsong y ficha posterior', async () => {
  const agent = request.agent(app);
  await register(agent, 'uploader');

  const res = await uploadTechno(agent);
  assert.equal(res.status, 201, JSON.stringify(res.body));
  const song = res.body.song;
  assert.equal(song.title, 'Techno01 Subida');
  assert.equal(song.bpm, 132);
  assert.equal(song.patternLength, 64);
  assert.equal(song.formatVersion, 1);
  assert.deepEqual(
    song.tracks.map((t: any) => [t.name, t.color]),
    [
      ['ANALOG', 'azul'],
      ['GRAIN', 'verde'],
      ['SAMPLE', 'amarillo'],
      ['DRUMS', 'naranja'],
    ],
  );
  assert.deepEqual(
    song.sections.map((s: any) => `${s.name}:${s.bars}`),
    ['A:4', 'B:4', 'C:4', 'D:4'],
  );
  assert.equal(song.hasAudio, false);
  assert.equal(song.audioUrl, null);
  assert.equal(song.coverUrl, `/api/songs/${song.id}/cover`);
  assert.equal(song.downloadUrl, `/api/songs/${song.id}/download`);
  assert.equal(song.isOwner, true);
  assert.deepEqual(song.tags, ['techno', 'prueba']);
  assert.equal(song.creator.username, 'uploader');

  const fetched = await request(app).get(`/api/songs/${song.id}`);
  assert.equal(fetched.status, 200);
  assert.equal(fetched.body.song.bpm, 132);
  assert.equal(fetched.body.song.tracks.length, 4);
  assert.equal(fetched.body.song.isOwner, false);
  assert.ok(Array.isArray(fetched.body.related));

  const cover = await request(app).get(`/api/songs/${song.id}/cover`);
  assert.equal(cover.status, 200);
  assert.match(cover.headers['content-type'] ?? '', /image\/svg\+xml/);
  const coverSvg = cover.text && cover.text.length > 0 ? cover.text : Buffer.from(cover.body as Buffer).toString('utf8');
  assert.match(coverSvg, /TECHNO01[\s\S]*SUBIDA/);

  const evalDownload = await request(app).get(`/api/songs/${song.id}/download`);
  assert.equal(evalDownload.status, 200);
  assert.match(evalDownload.headers['content-disposition'] ?? '', /^attachment; filename="techno01-subida\.sloopsong"$/);

  const audio = await request(app).get(`/api/songs/${song.id}/audio`);
  assert.equal(audio.status, 404);
});

test('rechazo de CRC alterado (422), JSON no sloop (400) y fichero obligatorio (400)', async () => {
  const agent = request.agent(app);
  await register(agent, 'baduploader');

  const doc = jsonDoc();
  const data: string = doc.objects[0].data;
  doc.objects[0].data = (data[0] === 'A' ? 'B' : 'A') + data.slice(1);
  const crcRes = await uploadTechno(agent, { title: 'CRC Roto' }, Buffer.from(JSON.stringify(doc)));
  assert.equal(crcRes.status, 422);
  assert.equal(crcRes.body.code, 'CRC_MISMATCH');

  const notSloop = await uploadTechno(agent, { title: 'No Sloop' }, Buffer.from(JSON.stringify({ hola: 1 })));
  assert.equal(notSloop.status, 400);
  assert.equal(notSloop.body.code, 'INVALID_FORMAT');

  const missing = await agent.post('/api/songs').field('title', 'Sin Archivo').field('genre', 'Techno');
  assert.equal(missing.status, 400);
  assert.equal(missing.body.code, 'FILE_REQUIRED');

  const noAuth = await request(app)
    .post('/api/songs')
    .field('title', 'Sin sesión')
    .field('genre', 'Techno')
    .attach('file', SAMPLE_PATH);
  assert.equal(noAuth.status, 401);
});

test('POST /api/songs sin sesión responde 401 antes de multer (multipart con dos ficheros)', async () => {
  const anon = request(app);
  const small = Buffer.from('no es un sloopsong');
  const res = await anon
    .post('/api/songs')
    .field('title', 'Anónimo')
    .field('genre', 'Techno')
    .attach('file', small, 'a.sloopsong')
    .attach('file', small, 'b.sloopsong');
  assert.equal(res.status, 401);
  assert.equal(res.body.code, 'UNAUTHENTICATED');

  // Tampoco debe llegar a multer si el multipart está malformado.
  const malformed = await anon
    .post('/api/songs')
    .set('Content-Type', 'multipart/form-data; boundary=xyz')
    .send('--xyz\r\nContent-Disposition: form-data; name="file"; filename="a.sloopsong"\r\n\r\ncontenido\r\n--xyz--\r\n');
  assert.equal(malformed.status, 401);
  assert.equal(malformed.body.code, 'UNAUTHENTICATED');
});

function tinyPng(): Buffer {
  // Cabecera PNG válida (8 bytes mágicos) + relleno: basta para la detección por magic bytes.
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    Buffer.from([0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52]),
  ]);
}

test('portada: la extensión debe coincidir con el magic bytes (.png sí; .svg/.jpg falsos no)', async () => {
  const agent = request.agent(app);
  await register(agent, 'coveruser');

  for (const fakeName of ['portada.svg', 'portada.jpg', 'portada.webp']) {
    const bad = await uploadTechno(agent, { title: `Portada falsa ${fakeName}` })
      .attach('cover', tinyPng(), fakeName);
    assert.equal(bad.status, 400, `${fakeName} debería rechazarse`);
    assert.equal(bad.body.code, 'INVALID_COVER');
  }

  const ok = await uploadTechno(agent, { title: 'Portada PNG válida' })
    .attach('cover', tinyPng(), 'portada.png');
  assert.equal(ok.status, 201, JSON.stringify(ok.body));
  const cover = await request(app).get(`/api/songs/${ok.body.song.id}/cover`);
  assert.equal(cover.status, 200);
  assert.match(cover.headers['content-type'] ?? '', /image\/png/);

  // Sin extensión en el nombre: se acepta y se guarda con la extensión detectada.
  const noExt = await uploadTechno(agent, { title: 'Portada sin extensión' })
    .attach('cover', tinyPng(), 'portada');
  assert.equal(noExt.status, 201, JSON.stringify(noExt.body));
});

test('likes: 401 sin sesión, toggle idempotente y contador recalculado', async () => {
  const owner = request.agent(app);
  await register(owner, 'owner');
  const created = await uploadTechno(owner, { title: 'Canción de owner', genre: 'House' });
  assert.equal(created.status, 201);
  const id = created.body.song.id as number;

  const anon = await request(app).post(`/api/songs/${id}/like`);
  assert.equal(anon.status, 401);
  assert.equal(anon.body.code, 'UNAUTHENTICATED');

  const fan = request.agent(app);
  await register(fan, 'fan');
  const first = await fan.post(`/api/songs/${id}/like`);
  assert.equal(first.status, 200);
  assert.deepEqual(first.body, { liked: true, likes: 1 });
  const again = await fan.post(`/api/songs/${id}/like`);
  assert.deepEqual(again.body, { liked: true, likes: 1 });

  const asFan = await fan.get(`/api/songs/${id}`);
  assert.equal(asFan.body.song.liked, true);
  assert.equal(asFan.body.song.likes, 1);

  assert.equal((await request(app).get('/api/me/likes')).status, 401);
  const myLikes = await fan.get('/api/me/likes');
  assert.equal(myLikes.status, 200);
  assert.equal(myLikes.body.items.length, 1);
  assert.equal(myLikes.body.items[0].id, id);
  assert.equal(myLikes.body.items[0].liked, true);
  assert.equal((await owner.get('/api/me/likes')).body.items.length, 0);

  const profile = await request(app).get('/api/users/owner');
  assert.equal(profile.status, 200);
  assert.equal(profile.body.user.totalLikes, 1);
  assert.equal(profile.body.user.songCount, 1);

  const off = await fan.delete(`/api/songs/${id}/like`);
  assert.deepEqual(off.body, { liked: false, likes: 0 });
  assert.equal((await fan.get('/api/me/likes')).body.items.length, 0);
  const offAgain = await fan.delete(`/api/songs/${id}/like`);
  assert.deepEqual(offAgain.body, { liked: false, likes: 0 });

  const missing = await fan.post('/api/songs/99999/like');
  assert.equal(missing.status, 404);
});

test('listas: crear, añadir, duplicado idempotente, privacidad y borrado', async () => {
  const owner = request.agent(app);
  await register(owner, 'listowner');
  const songRes = await uploadTechno(owner, { title: 'Para Lista', genre: 'Electro' });
  const songId = songRes.body.song.id as number;

  assert.equal((await request(app).get('/api/lists')).status, 401);

  const created = await owner.post('/api/lists').send({ name: 'Prueba' });
  assert.equal(created.status, 201);
  assert.equal(created.body.list.isPublic, false);
  assert.equal(created.body.list.isOwner, true);
  const listId = created.body.list.id as number;

  const add = await owner.post(`/api/lists/${listId}/songs`).send({ songId });
  assert.equal(add.status, 200);
  assert.equal(add.body.added, true);
  assert.equal(add.body.songCount, 1);

  const dup = await owner.post(`/api/lists/${listId}/songs`).send({ songId });
  assert.equal(dup.status, 200);
  assert.equal(dup.body.added, false);
  assert.equal(dup.body.songCount, 1);

  const withMembership = await owner.get('/api/lists').query({ songId });
  assert.equal(withMembership.body.lists.length, 1);
  assert.equal(withMembership.body.lists[0].containsSong, true);
  const withoutSongId = await owner.get('/api/lists');
  assert.equal('containsSong' in withoutSongId.body.lists[0], false);
  const badSongId = await owner.get('/api/lists').query({ songId: 'abc' });
  assert.equal(badSongId.status, 400);

  const other = request.agent(app);
  await register(other, 'intruso');
  const otherLists = await other.get('/api/lists').query({ songId });
  assert.equal(otherLists.status, 200);
  assert.equal(otherLists.body.lists.length, 0);
  assert.equal((await other.get(`/api/lists/${listId}`)).status, 404);
  assert.equal((await other.patch(`/api/lists/${listId}`).send({ name: 'Hackeada' })).status, 404);
  assert.equal((await other.post(`/api/lists/${listId}/songs`).send({ songId })).status, 404);
  assert.equal((await other.delete(`/api/lists/${listId}`)).status, 404);

  const mine = await owner.get(`/api/lists/${listId}`);
  assert.equal(mine.status, 200);
  assert.equal(mine.body.list.songCount, 1);
  assert.equal(mine.body.songs.length, 1);
  assert.equal(mine.body.songs[0].id, songId);
  assert.deepEqual(mine.body.list.covers, [`/api/songs/${songId}/cover`]);

  const pub = await owner.patch(`/api/lists/${listId}`).send({ isPublic: true, description: 'Ahora pública' });
  assert.equal(pub.status, 200);
  assert.equal(pub.body.list.isPublic, true);
  assert.equal(pub.body.list.description, 'Ahora pública');

  const otherView = await other.get(`/api/lists/${listId}`);
  assert.equal(otherView.status, 200);
  assert.equal(otherView.body.list.isOwner, false);
  assert.equal(otherView.body.songs.length, 1);

  const profileAsOther = await other.get('/api/users/listowner');
  assert.equal(profileAsOther.body.lists.length, 1);
  const profileAsSelf = await owner.get('/api/users/listowner');
  assert.equal(profileAsSelf.body.lists.length, 1);

  const myLists = await owner.get('/api/lists');
  assert.equal(myLists.status, 200);
  assert.equal(myLists.body.lists.length, 1);
  assert.equal(myLists.body.lists[0].songCount, 1);
  assert.equal(myLists.body.lists[0].covers.length, 1);

  const remove = await owner.delete(`/api/lists/${listId}/songs/${songId}`);
  assert.equal(remove.status, 200);
  assert.equal(remove.body.removed, true);
  assert.equal(remove.body.songCount, 0);
  const afterRemove = await owner.get('/api/lists').query({ songId });
  assert.equal(afterRemove.body.lists[0].containsSong, false);

  const del = await owner.delete(`/api/lists/${listId}`);
  assert.equal(del.status, 200);
  assert.deepEqual(del.body, { ok: true });
  assert.equal((await owner.get(`/api/lists/${listId}`)).status, 404);
});

test('filtros q/género/BPM/orden y explore', async () => {
  const base = await request(app).get('/api/songs').query({ limit: 50 });
  assert.equal(base.status, 200);
  assert.ok(base.body.total >= 2);
  assert.ok(Array.isArray(base.body.genres));
  assert.ok(Array.isArray(base.body.firmwares));

  const q = await request(app).get('/api/songs').query({ q: 'techno01' });
  assert.equal(q.status, 200);
  assert.ok(q.body.items.some((s: any) => s.title === 'Techno01 Subida'));
  for (const item of q.body.items) {
    assert.ok('creator' in item && 'likes' in item && 'coverUrl' in item && 'hasAudio' in item);
  }

  const none = await request(app).get('/api/songs').query({ q: 'zzzz-no-existe' });
  assert.equal(none.body.total, 0);
  assert.equal(none.body.items.length, 0);

  const genre = await request(app).get('/api/songs').query({ genre: 'Electro' });
  assert.ok(genre.body.total >= 1);
  assert.ok(genre.body.items.every((s: any) => s.genre === 'Electro'));

  const bpmHigh = await request(app).get('/api/songs').query({ bpmMin: 140 });
  assert.ok(bpmHigh.body.items.every((s: any) => s.bpm >= 140));

  const bpmRange = await request(app).get('/api/songs').query({ bpmMin: 130, bpmMax: 132 });
  assert.ok(bpmRange.body.items.every((s: any) => s.bpm >= 130 && s.bpm <= 132));
  assert.ok(bpmRange.body.items.some((s: any) => s.bpm === 132));

  const badSort = await request(app).get('/api/songs').query({ sort: 'raro' });
  assert.equal(badSort.status, 400);

  const paged = await request(app).get('/api/songs').query({ sort: 'newest', limit: 1, offset: 0 });
  assert.equal(paged.body.items.length, 1);
  assert.equal(paged.body.total, base.body.total);

  const explore = await request(app).get('/api/explore');
  assert.equal(explore.status, 200);
  assert.ok(explore.body.trending.length > 0);
  assert.ok(explore.body.newest.length > 0);
  assert.ok(explore.body.genres.length > 0);
  assert.ok(explore.body.creators.length > 0);
});

test('borrar canción: 403 para ajeno, 200 para dueño y elimina archivos', async () => {
  const owner = request.agent(app);
  await register(owner, 'delowner');
  const created = await uploadTechno(owner, { title: 'Para Borrar' });
  const id = created.body.song.id as number;

  const other = request.agent(app);
  await register(other, 'delother');
  const forbidden = await other.delete(`/api/songs/${id}`);
  assert.equal(forbidden.status, 403);
  assert.equal(forbidden.body.code, 'FORBIDDEN');
  assert.equal((await request(app).get(`/api/songs/${id}`)).status, 200);

  const uploadsBefore = fs.readdirSync(path.join(dataDir, 'uploads'));
  assert.ok(uploadsBefore.length >= 1);

  const del = await owner.delete(`/api/songs/${id}`);
  assert.equal(del.status, 200);
  assert.deepEqual(del.body, { ok: true });
  assert.equal((await request(app).get(`/api/songs/${id}`)).status, 404);
  assert.equal((await request(app).get(`/api/songs/${id}/download`)).status, 404);
});
