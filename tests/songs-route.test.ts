import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createSession, registerUser } from '../lib/auth';
import { createPgliteDb, type Db } from '../lib/db';
import { migrate } from '../lib/migrate';
import { POST } from '../app/api/songs/route';

const REAL_BYTES = new Uint8Array(
  fs.readFileSync(path.join(process.cwd(), 'techno01.sloopsong')),
);

let db: Db;
let userId: string;
let token: string;
let tmpDir: string;
let previousUploadDir: string | undefined;

function setDbCache(value: Promise<Db> | undefined): void {
  const g = globalThis as typeof globalThis & { __sloophubDb?: Promise<Db> };
  g.__sloophubDb = value;
}

function listFiles(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  const out: string[] = [];
  const walk = (current: string): void => {
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      const full = path.join(current, entry.name);
      if (entry.isDirectory()) walk(full);
      else out.push(path.relative(dir, full));
    }
  };
  walk(dir);
  return out.sort();
}

function uploadRequest(form: FormData): Request {
  return new Request('http://localhost/api/songs', {
    method: 'POST',
    headers: { cookie: `sloophub_session=${token}` },
    body: form,
  });
}

before(async () => {
  db = await createPgliteDb(':memory:');
  await migrate(db);
  const user = await registerUser(db, {
    username: 'routeuploader',
    displayName: 'Route Uploader',
    password: 'password-123',
  });
  userId = user.id;
  const session = await createSession(db, userId);
  token = session.token;
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sloophub-songs-route-'));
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

test('songs-route: POST con campo audio → 400 INVALID_FORM sin escribir archivos', async () => {
  const form = new FormData();
  form.append('file', new File([REAL_BYTES], 'techno01.sloopsong', { type: 'application/json' }));
  form.append('title', 'Con Audio');
  form.append('genre', 'Techno');
  form.append('audio', new File([new Uint8Array([0x49, 0x44, 0x33, 0x04])], 'preview.mp3', { type: 'audio/mpeg' }));

  const res = await POST(uploadRequest(form));
  assert.equal(res.status, 400);
  const body = (await res.json()) as { error?: string; code?: string };
  assert.equal(body.code, 'INVALID_FORM');
  assert.equal(
    body.error,
    'El audio de vista previa no está permitido; solo se admite .sloopsong y portada opcional',
  );
  assert.deepEqual(listFiles(tmpDir), []);
});

