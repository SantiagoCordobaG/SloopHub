import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  contentTypeForKey,
  createLocalStorage,
  createR2Storage,
  getR2Config,
  getStorage,
  isR2Configured,
  isValidObjectKey,
  publicUrl,
  type ObjectStorage,
} from '../lib/storage';

const R2_ENV = {
  R2_ACCOUNT_ID: 'account-demo',
  R2_BUCKET: 'sloophub-assets',
  R2_ACCESS_KEY_ID: 'key-demo',
  R2_SECRET_ACCESS_KEY: 'secret-demo',
  R2_PUBLIC_BASE_URL: 'https://cdn.example.test/',
};

test('storage: sin variables R2, las claves relativas usan /api/media', () => {
  assert.equal(isR2Configured({}), false);
  assert.equal(getR2Config({}), null);
  assert.equal(publicUrl('covers/techno01.webp', {}), '/api/media/covers/techno01.webp');
  assert.equal(publicUrl('covers/x.webp', {}), '/api/media/covers/x.webp');
  // Root-relative y absolutas pasan tal cual.
  assert.equal(publicUrl('/audio/techno01.mp3', {}), '/audio/techno01.mp3');
  assert.equal(publicUrl('https://example.test/x.mp3', {}), 'https://example.test/x.mp3');
  assert.equal(publicUrl('data:image/png;base64,AAAA', {}), 'data:image/png;base64,AAAA');
  assert.equal(publicUrl('blob:https://example.test/1', {}), 'blob:https://example.test/1');
  assert.equal(publicUrl('   ', {}), '');
  assert.equal(publicUrl('', {}), '');
});

test('storage: con R2 configurado, claves relativas usan la base pública y root-relative pasan tal cual', () => {
  assert.equal(isR2Configured(R2_ENV), true);
  assert.equal(
    publicUrl('seeds/techno01.sloopsong', R2_ENV),
    'https://cdn.example.test/seeds/techno01.sloopsong',
  );
  assert.equal(
    publicUrl('covers/x.webp', R2_ENV),
    'https://cdn.example.test/covers/x.webp',
  );
  // Una ruta root-relative ya construida no se reescribe aunque haya R2.
  assert.equal(publicUrl('/covers/techno01.webp', R2_ENV), '/covers/techno01.webp');
  assert.equal(
    publicUrl('https://other.example/x.webp', R2_ENV),
    'https://other.example/x.webp',
  );
});

test('storage: configuración R2 incompleta no se considera activa', () => {
  const partial = { ...R2_ENV, R2_SECRET_ACCESS_KEY: '' };
  assert.equal(isR2Configured(partial), false);
  assert.equal(getR2Config(partial), null);
  assert.equal(publicUrl('covers/a.webp', partial), '/api/media/covers/a.webp');
  assert.equal(getR2Config({ ...R2_ENV, R2_PUBLIC_BASE_URL: '' }), null);
});

test('storage: isValidObjectKey y contentTypeForKey', () => {
  assert.equal(isValidObjectKey('songs/abc-123.sloopsong'), true);
  assert.equal(isValidObjectKey('covers/abc.svg'), true);
  assert.equal(isValidObjectKey('covers/abc.PNG'), false);
  assert.equal(isValidObjectKey('audio/abc.mp3'), true);
  assert.equal(isValidObjectKey('covers/../x.png'), false);
  assert.equal(isValidObjectKey('covers/sub/x.png'), false);
  assert.equal(isValidObjectKey('other/x.png'), false);
  assert.equal(isValidObjectKey('covers/-x.png'), false);
  assert.equal(isValidObjectKey(''), false);

  assert.equal(contentTypeForKey('covers/x.svg'), 'image/svg+xml');
  assert.equal(contentTypeForKey('covers/x.png'), 'image/png');
  assert.equal(contentTypeForKey('covers/x.jpg'), 'image/jpeg');
  assert.equal(contentTypeForKey('covers/x.jpeg'), 'image/jpeg');
  assert.equal(contentTypeForKey('covers/x.webp'), 'image/webp');
  assert.equal(contentTypeForKey('audio/x.mp3'), 'audio/mpeg');
  assert.equal(contentTypeForKey('audio/x.ogg'), 'audio/ogg');
  assert.equal(contentTypeForKey('audio/x.wav'), 'audio/wav');
  assert.equal(contentTypeForKey('audio/x.m4a'), 'audio/mp4');
  assert.equal(contentTypeForKey('songs/x.sloopsong'), 'application/octet-stream');
});

let tmpDir: string;
let localStorage: ObjectStorage;

before(() => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sloophub-storage-'));
  localStorage = createLocalStorage(tmpDir);
});

after(() => {
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

test('storage local: put crea directorios, get devuelve bytes y delete borra (ENOENT ignorado)', async () => {
  const payload = new Uint8Array([1, 2, 3, 4, 5]);
  await localStorage.put('covers/test-1.svg', payload, 'image/svg+xml');
  const abs = path.join(tmpDir, 'covers', 'test-1.svg');
  assert.equal(fs.existsSync(abs), true);
  assert.deepEqual([...fs.readFileSync(abs)], [1, 2, 3, 4, 5]);

  const got = await localStorage.get('covers/test-1.svg');
  assert.ok(got);
  assert.deepEqual([...got.bytes], [1, 2, 3, 4, 5]);
  assert.equal(got.contentType, 'image/svg+xml');
  assert.equal(await localStorage.get('covers/no-existe.svg'), null);

  await localStorage.delete('covers/test-1.svg');
  assert.equal(fs.existsSync(abs), false);
  await localStorage.delete('covers/test-1.svg'); // ENOENT ignorado
  assert.equal(localStorage.kind, 'local');
});

test('storage local: rechaza claves inválidas y path traversal', async () => {
  assert.equal(isValidObjectKey('../x.png'), false);
  await assert.rejects(localStorage.put('../escape.png', new Uint8Array([1]), 'image/png'));
  await assert.rejects(localStorage.get('..%2Fescape.png'));
  await assert.rejects(localStorage.get('covers/../escape.png'));
  await assert.rejects(localStorage.delete('songs/../x.sloopsong'));
  await assert.rejects(localStorage.put('seeds/x.sloopsong', new Uint8Array([1]), 'application/octet-stream'));
  assert.equal(fs.existsSync(path.join(path.dirname(tmpDir), 'escape.png')), false);
});

test('storage local: getStorage usa UPLOAD_DIR y cachea la instancia', () => {
  const env = { UPLOAD_DIR: tmpDir };
  const a = getStorage(env);
  const b = getStorage(env);
  assert.equal(a.kind, 'local');
  assert.equal(a, b);
});

interface SentCommand {
  name: string;
  input: Record<string, unknown>;
}

function fakeR2(handlers: {
  get?: (input: Record<string, unknown>) => Promise<unknown>;
  put?: (input: Record<string, unknown>) => Promise<unknown>;
  del?: (input: Record<string, unknown>) => Promise<unknown>;
} = {}): { client: { send: (cmd: unknown) => Promise<unknown> }; sent: SentCommand[] } {
  const sent: SentCommand[] = [];
  const client = {
    async send(cmd: unknown): Promise<unknown> {
      const c = cmd as { constructor: { name: string }; input: Record<string, unknown> };
      const name = c.constructor.name;
      sent.push({ name, input: c.input });
      if (name === 'PutObjectCommand') return handlers.put ? handlers.put(c.input) : {};
      if (name === 'GetObjectCommand') return handlers.get ? handlers.get(c.input) : {};
      if (name === 'DeleteObjectCommand') return handlers.del ? handlers.del(c.input) : {};
      throw new Error(`Comando inesperado: ${name}`);
    },
  };
  return { client, sent };
}

test('storage R2: put/get/delete envían las órdenes correctas con cliente inyectado', async () => {
  const config = getR2Config(R2_ENV);
  assert.ok(config);
  const bytes = new Uint8Array([9, 8, 7]);
  const fake = fakeR2({
    get: async () => ({
      Body: { transformToByteArray: async () => bytes },
      ContentType: 'image/png',
    }),
  });
  const r2 = createR2Storage(config, { client: fake.client });
  assert.equal(r2.kind, 'r2');

  await r2.put('covers/abc.png', bytes, 'image/png');
  assert.equal(fake.sent[0]?.name, 'PutObjectCommand');
  assert.equal(fake.sent[0]?.input.Bucket, 'sloophub-assets');
  assert.equal(fake.sent[0]?.input.Key, 'covers/abc.png');
  assert.equal(fake.sent[0]?.input.ContentType, 'image/png');
  assert.deepEqual([...(fake.sent[0]?.input.Body as Uint8Array)], [9, 8, 7]);

  const got = await r2.get('covers/abc.png');
  assert.ok(got);
  assert.deepEqual([...got.bytes], [9, 8, 7]);
  assert.equal(got.contentType, 'image/png');
  assert.equal(fake.sent[1]?.name, 'GetObjectCommand');
  assert.equal(fake.sent[1]?.input.Bucket, 'sloophub-assets');
  assert.equal(fake.sent[1]?.input.Key, 'covers/abc.png');

  await r2.delete('covers/abc.png');
  assert.equal(fake.sent[2]?.name, 'DeleteObjectCommand');
  assert.equal(fake.sent[2]?.input.Bucket, 'sloophub-assets');
  assert.equal(fake.sent[2]?.input.Key, 'covers/abc.png');
});

test('storage R2: get devuelve null si el objeto no existe (NoSuchKey/404)', async () => {
  const config = getR2Config(R2_ENV);
  assert.ok(config);
  const noSuchKey = fakeR2({
    get: async () => {
      const err = new Error('NoSuchKey') as Error & { name: string };
      err.name = 'NoSuchKey';
      throw err;
    },
  });
  const r2a = createR2Storage(config, { client: noSuchKey.client });
  assert.equal(await r2a.get('covers/missing.png'), null);

  const notFound = fakeR2({
    get: async () => {
      const err = new Error('404') as Error & { $metadata?: { httpStatusCode: number } };
      err.$metadata = { httpStatusCode: 404 };
      throw err;
    },
  });
  const r2b = createR2Storage(config, { client: notFound.client });
  assert.equal(await r2b.get('covers/missing.png'), null);

  const otherError = fakeR2({
    get: async () => {
      throw new Error('network');
    },
  });
  const r2c = createR2Storage(config, { client: otherError.client });
  await assert.rejects(r2c.get('covers/x.png'), /network/);
});
