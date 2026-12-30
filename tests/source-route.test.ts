import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { registerUser } from '../lib/auth';
import { createPgliteDb, type Db } from '../lib/db';
import { migrate } from '../lib/migrate';
import { createLocalStorage } from '../lib/storage';
import { resolveDownload } from '../lib/upload';
import { GET } from '../app/api/songs/[slug]/source/route';

const REAL_SHA = 'fd765720688b6a66086004ace5632c5de6a8f8e2acebac02f988c6561ae7150f';
const EXPECTED_BYTES = new Uint8Array(
  fs.readFileSync(path.join(process.cwd(), 'public', 'seeds', 'techno01.sloopsong')),
);

let db: Db;
let tmpDir: string;
let previousUploadDir: string | undefined;

function setDbCache(value: Promise<Db> | undefined): void {
  const g = globalThis as typeof globalThis & { __sloophubDb?: Promise<Db> };
  g.__sloophubDb = value;
}

before(async () => {
  db = await createPgliteDb(':memory:');
  await migrate(db);
  const user = await registerUser(db, {
    username: 'seedowner',
    displayName: 'Seed Owner',
    password: 'password-123',
  });
  await db.query(
    `INSERT INTO public.songs
       (slug, title, creator_id, genre, bpm, musical_key, duration_sec, firmware,
        format_version, pattern_length, file_url, file_bytes, file_sha256)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)`,
    [
      'seed-song',
      'Seed Song',
      user.id,
      'Techno',
      132,
      'E Min',
      29.09,
      'FELUCCA SLOOP 2.8.5',
      1,
      64,
      '/seeds/techno01.sloopsong',
      EXPECTED_BYTES.length,
      REAL_SHA,
    ],
  );
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sloophub-source-'));
  previousUploadDir = process.env.UPLOAD_DIR;
  process.env.UPLOAD_DIR = tmpDir;
  setDbCache(Promise.resolve(db));
});

after(async () => {
  setDbCache(undefined);
  if (previousUploadDir === undefined) delete process.env.UPLOAD_DIR;
  else process.env.UPLOAD_DIR = previousUploadDir;
  await db.close();
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

test('source-route: resolveDownload sirve los bytes de la semilla', async () => {
  const file = await resolveDownload(db, createLocalStorage(tmpDir), 'seed-song');
  assert.ok(file);
  assert.equal(Buffer.from(file.bytes).toString('hex').length, EXPECTED_BYTES.length * 2);
  const sha = crypto.createHash('sha256').update(file.bytes).digest('hex');
  assert.equal(sha, REAL_SHA);
});

test('source-route: GET devuelve el .sloopsong original inline con cabeceras', async () => {
  const res = await GET(new Request('http://localhost/api/songs/seed-song/source'), {
    params: Promise.resolve({ slug: 'seed-song' }),
  });
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('content-type'), 'application/json; charset=utf-8');
  assert.equal(
    res.headers.get('content-disposition'),
    'inline; filename="seed-song.sloopsong"',
  );
  assert.equal(res.headers.get('cache-control'), 'public, max-age=0, must-revalidate');
  assert.equal(res.headers.get('content-length'), String(EXPECTED_BYTES.length));
  assert.equal(res.headers.get('etag'), `"${REAL_SHA}"`);
  assert.equal(res.headers.get('x-content-sha256'), REAL_SHA);

  const bytes = new Uint8Array(await res.arrayBuffer());
  assert.equal(bytes.length, EXPECTED_BYTES.length);
  assert.deepEqual(bytes, EXPECTED_BYTES);
  const sha = crypto.createHash('sha256').update(bytes).digest('hex');
  assert.equal(sha, REAL_SHA);
});

test('source-route: slug inexistente → 404 JSON SONG_NOT_FOUND', async () => {
  const res = await GET(new Request('http://localhost/api/songs/no-existe/source'), {
    params: Promise.resolve({ slug: 'no-existe' }),
  });
  assert.equal(res.status, 404);
  assert.match(res.headers.get('content-type') ?? '', /^application\/json/);
  const body = (await res.json()) as { error: string; code: string };
  assert.equal(body.code, 'SONG_NOT_FOUND');
});
