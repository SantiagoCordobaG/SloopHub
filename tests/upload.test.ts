import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import { registerUser } from '../lib/auth';
import { createPgliteDb, type Db } from '../lib/db';
import { HttpError } from '../lib/http';
import { migrate } from '../lib/migrate';
import { crc32, fnv1a32 } from '../lib/sloopsong';
import { createLocalStorage, type ObjectStorage } from '../lib/storage';
import {
  COVER_WEBP_QUALITY,
  MAX_COVER_BYTES,
  MAX_COVER_DIMENSION,
  MIN_COVER_DIMENSION,
  MAX_SLOOPSONG_BYTES,
  createSongFromUpload,
  detectImage,
  renderCoverSvg,
  resolveDownload,
  slugify,
  uniqueSlug,
} from '../lib/upload';

const REAL_PATH = path.join(process.cwd(), 'techno01.sloopsong');
const REAL_BYTES = new Uint8Array(fs.readFileSync(REAL_PATH));
const REAL_SHA = 'fd765720688b6a66086004ace5632c5de6a8f8e2acebac02f988c6561ae7150f';
const REAL_TEXT = fs.readFileSync(REAL_PATH, 'utf8');

let db: Db;
let userId: string;
let tmpDir: string;
let storage: ObjectStorage;

const sha256 = (bytes: Uint8Array): string =>
  crypto.createHash('sha256').update(bytes).digest('hex');

async function expectHttpError(
  promise: Promise<unknown>,
  status: number,
  code: string,
): Promise<HttpError> {
  try {
    await promise;
  } catch (err) {
    assert.ok(err instanceof HttpError, `esperaba HttpError, recibí ${String(err)}`);
    assert.equal(err.status, status);
    assert.equal(err.code, code);
    return err;
  }
  assert.fail('se esperaba un HttpError');
}

async function songCount(): Promise<number> {
  const row = await db.one<{ c: number }>('SELECT COUNT(*)::int AS c FROM public.songs');
  return Number(row?.c ?? 0);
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

async function makePng(
  width: number,
  height: number,
  options: { channels?: 3 | 4; alpha?: number } = {},
): Promise<Uint8Array> {
  const channels = options.channels ?? 3;
  const alpha = options.alpha ?? 1;
  const buf = await sharp({
    create: {
      width,
      height,
      channels,
      background: { r: 40, g: 120, b: 200, alpha },
    },
  })
    .png()
    .toBuffer();
  return new Uint8Array(buf);
}

function assertWebpHeader(bytes: Uint8Array): void {
  assert.equal(Buffer.from(bytes.subarray(0, 4)).toString('ascii'), 'RIFF');
  assert.equal(Buffer.from(bytes.subarray(8, 12)).toString('ascii'), 'WEBP');
}

function corruptCrcFile(): Uint8Array {
  const doc = JSON.parse(REAL_TEXT) as { objects: { data: string }[] };
  const data = doc.objects[0]!.data;
  const first = data[0] === 'A' ? 'B' : 'A';
  doc.objects[0]!.data = first + data.slice(1);
  return new Uint8Array(Buffer.from(JSON.stringify(doc), 'utf8'));
}

function fun5File(): Uint8Array {
  const raw = Buffer.alloc(3816);
  raw.writeUInt32LE(0x46554e36, 0);
  raw.writeUInt32LE(3816, 4);
  raw.writeInt16LE(120, 8);
  for (let t = 0; t < 4; t++) {
    const base = 76 + t * 934;
    raw.writeInt16LE(16, base + 29 * 2);
  }
  raw.writeUInt32LE(fnv1a32(raw.subarray(0, raw.length - 4)), raw.length - 4);
  raw.writeUInt32LE(0x46554e35, 0);
  raw.writeUInt32LE(fnv1a32(raw.subarray(0, raw.length - 4)), raw.length - 4);
  const doc = {
    format: 'sloop-song',
    version: 1,
    name: 'Test',
    firmware: 'FELUCCA SLOOP 2.8.5',
    objects: [{ id: 0, len: raw.length, crc: crc32(raw), data: raw.toString('base64') }],
  };
  return new Uint8Array(Buffer.from(JSON.stringify(doc), 'utf8'));
}

const PNG_BYTES = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
  0x01, 0x02, 0x03,
]);

before(async () => {
  db = await createPgliteDb(':memory:');
  await migrate(db);
  const user = await registerUser(db, {
    username: 'uploader',
    displayName: 'Uploader',
    password: 'password-123',
  });
  userId = user.id;
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sloophub-upload-'));
  storage = createLocalStorage(tmpDir);
});

after(async () => {
  await db.close();
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

test('upload: el esquema final de songs no tiene columnas ni índice de audio heredado', async () => {
  const cols = await db.query<{ column_name: string }>(
    `SELECT column_name FROM information_schema.columns
     WHERE table_schema = 'public' AND table_name = 'songs' AND column_name LIKE 'audio%'`,
  );
  assert.deepEqual(cols, []);
  const idx = await db.query<{ indexname: string }>(
    `SELECT indexname FROM pg_indexes
     WHERE schemaname = 'public' AND tablename = 'songs' AND indexdef LIKE '%audio%'`,
  );
  assert.deepEqual(idx, []);
});

test('upload: techno01.sloopsong real se sube, guarda campos reales y descarga idéntico', async () => {
  const before = await songCount();
  const created = await createSongFromUpload(db, storage, userId, {
    file: { bytes: REAL_BYTES, originalName: 'techno01.sloopsong', mime: 'application/json' },
    title: '  Techno01  ',
    genre: 'Techno',
    description: '  Bajada real  ',
    tags: ['#hardware', ' demo '],
    now: new Date('2026-12-29T12:00:00.000Z'),
  });

  assert.equal(created.slug, 'techno01');
  assert.equal(created.title, 'Techno01');
  assert.match(created.id, /^[0-9a-f-]{36}$/);
  assert.equal(await songCount(), before + 1);

  const row = await db.one<Record<string, unknown>>(
    `SELECT id::text AS id, slug, title, creator_id::text AS creator_id, genre, description,
            tags, bpm, musical_key, duration_sec, firmware, format_version, sections, tracks,
            pattern_length, file_url, file_bytes, file_crc, file_sha256, cover_url,
            created_at, storage_bytes
       FROM public.songs WHERE id = $1`,
    [created.id],
  );
  assert.ok(row);
  assert.equal(row.slug, 'techno01');
  assert.equal(row.title, 'Techno01');
  assert.equal(row.creator_id, userId);
  assert.equal(row.genre, 'Techno');
  assert.equal(row.description, 'Bajada real');
  assert.deepEqual(row.tags, ['hardware', 'demo']);
  assert.equal(Number(row.bpm), 132);
  assert.equal(row.musical_key, 'E Min');
  assert.equal(Number(row.duration_sec), 29.09);
  assert.equal(row.firmware, 'FELUCCA SLOOP 2.8.5');
  assert.equal(Number(row.format_version), 1);
  assert.equal((row.sections as unknown[]).length, 4);
  assert.equal((row.tracks as unknown[]).length, 4);
  assert.equal(Number(row.pattern_length), 64);
  assert.equal(row.file_url, '/api/songs/techno01/download');
  assert.equal(Number(row.file_bytes), 5376);
  assert.equal(Number(row.file_crc), 2476984695);
  assert.equal(Number(row.storage_bytes), 5376 + Buffer.byteLength(renderCoverSvg({ title: 'Techno01', genre: 'Techno' }), 'utf8'));
  assert.equal(row.file_sha256, REAL_SHA);
  assert.equal(row.cover_url, `/api/media/covers/${created.id}.svg`);
  assert.equal(new Date(String(row.created_at)).toISOString(), '2026-12-29T12:00:00.000Z');

  // Objeto .sloopsong idéntico byte a byte.
  const storedSong = await storage.get(`songs/${created.id}.sloopsong`);
  assert.ok(storedSong);
  assert.equal(sha256(storedSong.bytes), REAL_SHA);
  assert.equal(storedSong.bytes.length, 5376);

  // Portada SVG generada.
  const coverAbs = path.join(tmpDir, 'covers', `${created.id}.svg`);
  assert.equal(fs.existsSync(coverAbs), true);
  const svgText = fs.readFileSync(coverAbs, 'utf8');
  assert.ok(svgText.startsWith('<svg'));
  assert.ok(svgText.includes('TECHNO01'));
  assert.equal(svgText, renderCoverSvg({ title: 'Techno01', genre: 'Techno' }));

  // Descarga: mismos bytes y sha256.
  const download = await resolveDownload(db, storage, 'techno01');
  assert.ok(download);
  assert.equal(download.sha256, REAL_SHA);
  assert.equal(download.fileBytes, 5376);
  assert.equal(sha256(download.bytes), REAL_SHA);
  assert.deepEqual([...download.bytes], [...REAL_BYTES]);
});

test('upload: CRC alterado → 422 CRC_MISMATCH sin fila nueva ni objetos', async () => {
  const before = await songCount();
  const filesBefore = listFiles(tmpDir);
  const err = await expectHttpError(
    createSongFromUpload(db, storage, userId, {
      file: { bytes: corruptCrcFile(), originalName: 'corrupta.sloopsong' },
      title: 'Corrupta',
      genre: 'Techno',
    }),
    422,
    'CRC_MISMATCH',
  );
  assert.ok(err.message.length > 0);
  assert.equal(await songCount(), before);
  assert.deepEqual(listFiles(tmpDir), filesBefore);
});

test('upload: FUN5 → 422 UNSUPPORTED_PROJECT y no-JSON → 400 INVALID_JSON, sin residuos', async () => {
  const before = await songCount();
  const filesBefore = listFiles(tmpDir);

  await expectHttpError(
    createSongFromUpload(db, storage, userId, {
      file: { bytes: fun5File(), originalName: 'fun5.sloopsong' },
      title: 'FUN5',
      genre: 'Techno',
    }),
    422,
    'UNSUPPORTED_PROJECT',
  );

  await expectHttpError(
    createSongFromUpload(db, storage, userId, {
      file: { bytes: new Uint8Array(Buffer.from('no es json')), originalName: 'roto.sloopsong' },
      title: 'Roto',
      genre: 'Techno',
    }),
    400,
    'INVALID_JSON',
  );

  await expectHttpError(
    createSongFromUpload(db, storage, userId, {
      file: { bytes: REAL_BYTES, originalName: 'techno01.json' },
      title: 'Extensión mala',
      genre: 'Techno',
    }),
    400,
    'INVALID_FILE_TYPE',
  );

  assert.equal(await songCount(), before);
  assert.deepEqual(listFiles(tmpDir), filesBefore);
});

test('upload: validaciones de título, género, descripción y etiquetas', async () => {
  const before = await songCount();
  const filesBefore = listFiles(tmpDir);
  const base = { file: { bytes: REAL_BYTES, originalName: 'techno01.sloopsong' } };

  await expectHttpError(
    createSongFromUpload(db, storage, userId, { ...base, title: '', genre: 'Techno' }),
    422,
    'INVALID_TITLE',
  );
  await expectHttpError(
    createSongFromUpload(db, storage, userId, { ...base, title: 'x', genre: 'Techno' }),
    422,
    'INVALID_TITLE',
  );
  await expectHttpError(
    createSongFromUpload(db, storage, userId, { ...base, title: 'a'.repeat(81), genre: 'Techno' }),
    422,
    'INVALID_TITLE',
  );
  await expectHttpError(
    createSongFromUpload(db, storage, userId, { ...base, title: 'Válido', genre: 'Polka' }),
    422,
    'INVALID_GENRE',
  );
  await expectHttpError(
    createSongFromUpload(db, storage, userId, {
      ...base,
      title: 'Válido',
      genre: 'Techno',
      description: 'x'.repeat(501),
    }),
    422,
    'INVALID_DESCRIPTION',
  );
  await expectHttpError(
    createSongFromUpload(db, storage, userId, {
      ...base,
      title: 'Válido',
      genre: 'Techno',
      tags: ['a', 'b', 'c', 'd', 'e', 'f', 'g'],
    }),
    422,
    'INVALID_TAGS',
  );
  await expectHttpError(
    createSongFromUpload(db, storage, userId, {
      ...base,
      title: 'Válido',
      genre: 'Techno',
      tags: ['x'.repeat(25)],
    }),
    422,
    'INVALID_TAGS',
  );
  await expectHttpError(
    createSongFromUpload(db, storage, userId, {
      ...base,
      title: 'Válido',
      genre: 'Techno',
      tags: ['a\u0001b'],
    }),
    422,
    'INVALID_TAGS',
  );
  await expectHttpError(
    createSongFromUpload(db, storage, userId, {
      ...base,
      title: 'Válido',
      genre: 'Techno',
      tags: ['   '],
    }),
    422,
    'INVALID_TAGS',
  );

  assert.equal(await songCount(), before);
  assert.deepEqual(listFiles(tmpDir), filesBefore);
});

test('upload: slug duplicado añade -2, -3; slugify normaliza y recorta', async () => {
  assert.equal(slugify('Cámara Rápida!!'), 'camara-rapida');
  assert.equal(slugify('   ¿¿???  '), 'cancion');
  assert.equal(slugify('a'.repeat(100)).length, 60);

  assert.equal(await uniqueSlug(db, 'Techno01'), 'techno01-2');

  const second = await createSongFromUpload(db, storage, userId, {
    file: { bytes: REAL_BYTES, originalName: 'techno01.sloopsong' },
    title: 'Techno01',
    genre: 'Techno',
  });
  assert.equal(second.slug, 'techno01-2');

  const third = await createSongFromUpload(db, storage, userId, {
    file: { bytes: REAL_BYTES, originalName: 'techno01.sloopsong' },
    title: 'Techno01',
    genre: 'Techno',
  });
  assert.equal(third.slug, 'techno01-3');

  // Título largo con colisión: el sufijo no supera los 60 caracteres.
  const longTitle = 'M' + 'a'.repeat(78);
  const firstLong = await createSongFromUpload(db, storage, userId, {
    file: { bytes: REAL_BYTES, originalName: 'techno01.sloopsong' },
    title: longTitle,
    genre: 'House',
  });
  assert.equal(firstLong.slug.length, 60);
  const secondLong = await createSongFromUpload(db, storage, userId, {
    file: { bytes: REAL_BYTES, originalName: 'techno01.sloopsong' },
    title: longTitle,
    genre: 'House',
  });
  assert.ok(secondLong.slug.length <= 60);
  assert.ok(secondLong.slug.endsWith('-2'));
});

test('upload: portada inválida (SVG, magic falso, extensión/MIME incoherentes) → 400 sin residuos', async () => {
  const before = await songCount();
  const filesBefore = listFiles(tmpDir);
  const base = {
    file: { bytes: REAL_BYTES, originalName: 'techno01.sloopsong' },
    title: 'Portada Mala',
    genre: 'Techno',
  };

  await expectHttpError(
    createSongFromUpload(db, storage, userId, {
      ...base,
      cover: {
        bytes: new Uint8Array(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>')),
        originalName: 'cover.svg',
        mime: 'image/svg+xml',
      },
    }),
    400,
    'INVALID_COVER',
  );
  const fake = await expectHttpError(
    createSongFromUpload(db, storage, userId, {
      ...base,
      cover: { bytes: new Uint8Array([1, 2, 3, 4, 5]), originalName: 'cover.png', mime: 'image/png' },
    }),
    400,
    'INVALID_COVER',
  );
  assert.equal(fake.message, 'La portada debe ser JPEG, PNG o WebP (SVG no permitido)');

  await expectHttpError(
    createSongFromUpload(db, storage, userId, {
      ...base,
      cover: { bytes: PNG_BYTES, originalName: 'cover.jpg', mime: 'image/png' },
    }),
    400,
    'INVALID_COVER',
  );
  await expectHttpError(
    createSongFromUpload(db, storage, userId, {
      ...base,
      cover: { bytes: PNG_BYTES, originalName: 'cover.png', mime: 'image/svg+xml' },
    }),
    400,
    'INVALID_COVER',
  );

  assert.equal(await songCount(), before);
  assert.deepEqual(listFiles(tmpDir), filesBefore);
});

test('upload: portada PNG válida se convierte a WebP sin audio ni archivos audio/', async () => {
  assert.equal(MIN_COVER_DIMENSION, 200);
  assert.equal(MAX_COVER_DIMENSION, 600);
  assert.equal(COVER_WEBP_QUALITY, 72);

  const filesBefore = listFiles(tmpDir);
  const coverBytes = await makePng(800, 800);
  const created = await createSongFromUpload(db, storage, userId, {
    file: { bytes: REAL_BYTES, originalName: 'techno01.sloopsong' },
    title: 'Con Portada',
    genre: 'House',
    cover: { bytes: coverBytes, originalName: 'portada.png', mime: 'image/png' },
  });

  const row = await db.one<{ cover_url: string; storage_bytes: number | string }>(
    'SELECT cover_url, storage_bytes FROM public.songs WHERE id = $1',
    [created.id],
  );
  assert.ok(row);
  assert.equal(row.cover_url, `/api/media/covers/${created.id}.webp`);

  const storedCover = await storage.get(`covers/${created.id}.webp`);
  assert.ok(storedCover);
  assert.equal(Number(row.storage_bytes), REAL_BYTES.length + storedCover.bytes.length);
  assert.equal(storedCover.contentType, 'image/webp');
  assertWebpHeader(storedCover.bytes);
  const meta = await sharp(storedCover.bytes).metadata();
  assert.equal(meta.format, 'webp');
  assert.ok((meta.width ?? 0) <= MAX_COVER_DIMENSION);
  assert.ok((meta.height ?? 0) <= MAX_COVER_DIMENSION);

  // Solo se escriben el .sloopsong y la portada; nunca objetos bajo audio/.
  const added = listFiles(tmpDir).filter((f) => !filesBefore.includes(f));
  assert.deepEqual(added, [
    `covers/${created.id}.webp`,
    `songs/${created.id}.sloopsong`,
  ]);

  // Clientes como curl envían application/octet-stream: mandan los magic bytes.
  const octet = await createSongFromUpload(db, storage, userId, {
    file: { bytes: REAL_BYTES, originalName: 'techno01.sloopsong' },
    title: 'Con Portada Octet',
    genre: 'House',
    cover: { bytes: coverBytes, originalName: 'portada.png', mime: 'application/octet-stream' },
  });
  const octetRow = await db.one<{ cover_url: string }>(
    'SELECT cover_url FROM public.songs WHERE id = $1',
    [octet.id],
  );
  assert.equal(octetRow?.cover_url, `/api/media/covers/${octet.id}.webp`);
  assert.ok(await storage.get(`covers/${octet.id}.webp`));

  // Auditoría de imágenes: JPEG y WebP también se detectan.
  assert.equal(detectImage(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))?.ext, 'jpg');
  assert.equal(detectImage(new Uint8Array(Buffer.from('RIFF\x00\x00\x00\x00WEBP')))?.ext, 'webp');
  assert.equal(detectImage(new Uint8Array(Buffer.from('<svg/>'))), null);
});

test('upload: portada grande con detalle se redimensiona a 600×600 máx. y reduce peso sin restos', async () => {
  const detail = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="1200">
      <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#ff0055"/><stop offset="0.5" stop-color="#00ffaa"/>
        <stop offset="1" stop-color="#2244ff"/>
      </linearGradient></defs>
      <rect width="1600" height="1200" fill="url(#g)"/>
      <circle cx="400" cy="300" r="260" fill="#ffee00" opacity="0.7"/>
      <text x="80" y="1100" font-size="140" fill="#ffffff">SLOOPHUB</text>
    </svg>`,
  );
  const input = new Uint8Array(
    await sharp({
      create: {
        width: 1600,
        height: 1200,
        channels: 3,
        background: { r: 10, g: 10, b: 10 },
      },
    })
      .composite([{ input: detail, top: 0, left: 0 }])
      .jpeg({ quality: 100 })
      .toBuffer(),
  );

  const filesBefore = listFiles(tmpDir);
  const before = await songCount();
  const created = await createSongFromUpload(db, storage, userId, {
    file: { bytes: REAL_BYTES, originalName: 'techno01.sloopsong' },
    title: 'Portada Grande',
    genre: 'Techno',
    cover: { bytes: input, originalName: 'portada.jpeg', mime: 'image/jpeg' },
  });

  assert.equal(await songCount(), before + 1);
  const stored = await storage.get(`covers/${created.id}.webp`);
  assert.ok(stored);
  assert.equal(stored.contentType, 'image/webp');
  assertWebpHeader(stored.bytes);
  const meta = await sharp(stored.bytes).metadata();
  assert.equal(meta.format, 'webp');
  assert.equal(meta.width, 600);
  assert.equal(meta.height, 600);
  assert.ok((meta.width ?? 0) <= MAX_COVER_DIMENSION);
  assert.ok((meta.height ?? 0) <= MAX_COVER_DIMENSION);
  assert.ok(stored.bytes.length < input.length, `${stored.bytes.length} no es menor que ${input.length}`);

  const added = listFiles(tmpDir).filter((f) => !filesBefore.includes(f));
  assert.deepEqual(added, [
    `covers/${created.id}.webp`,
    `songs/${created.id}.sloopsong`,
  ]);
});

test('upload: portada PNG con alfa conserva transparencia en el WebP', async () => {
  const input = await makePng(800, 800, { channels: 4, alpha: 0.5 });
  const created = await createSongFromUpload(db, storage, userId, {
    file: { bytes: REAL_BYTES, originalName: 'techno01.sloopsong' },
    title: 'Portada Alfa',
    genre: 'Ambient',
    cover: { bytes: input, originalName: 'portada.png', mime: 'image/png' },
  });
  const stored = await storage.get(`covers/${created.id}.webp`);
  assert.ok(stored);
  assertWebpHeader(stored.bytes);
  const meta = await sharp(stored.bytes).metadata();
  assert.equal(meta.format, 'webp');
  assert.equal(meta.hasAlpha, true);
  assert.ok((meta.width ?? 0) <= MAX_COVER_DIMENSION);
  assert.ok((meta.height ?? 0) <= MAX_COVER_DIMENSION);
});

test('upload: portadas rechazadas (pequeña, corrupta, > 24 MP) → 400 INVALID_COVER sin residuos', async () => {
  const before = await songCount();
  const filesBefore = listFiles(tmpDir);
  const base = {
    file: { bytes: REAL_BYTES, originalName: 'techno01.sloopsong' },
    title: 'Portada Rechazada',
    genre: 'Techno',
  };

  const small = await makePng(120, 120);
  const smallErr = await expectHttpError(
    createSongFromUpload(db, storage, userId, {
      ...base,
      cover: { bytes: small, originalName: 'pequena.png', mime: 'image/png' },
    }),
    400,
    'INVALID_COVER',
  );
  assert.equal(smallErr.message, 'La portada debe medir al menos 200×200 px');

  const corruptErr = await expectHttpError(
    createSongFromUpload(db, storage, userId, {
      ...base,
      cover: { bytes: PNG_BYTES, originalName: 'rota.png', mime: 'image/png' },
    }),
    400,
    'INVALID_COVER',
  );
  assert.equal(
    corruptErr.message,
    'La portada no es una imagen válida o supera el límite de píxeles permitido',
  );

  const huge = await new Promise<Uint8Array>((resolve, reject) => {
    sharp({
      create: {
        width: 7000,
        height: 4000,
        channels: 3,
        background: { r: 0, g: 0, b: 0 },
      },
    })
      .png({ compressionLevel: 1 })
      .toBuffer()
      .then((buf) => resolve(new Uint8Array(buf)), reject);
  });
  await expectHttpError(
    createSongFromUpload(db, storage, userId, {
      ...base,
      cover: { bytes: huge, originalName: 'enorme.png', mime: 'image/png' },
    }),
    400,
    'INVALID_COVER',
  );

  assert.equal(await songCount(), before);
  assert.deepEqual(listFiles(tmpDir), filesBefore);
});

test('upload: fallo de storage en el segundo put no inserta fila y limpia lo escrito', async () => {
  const before = await songCount();
  const filesBefore = listFiles(tmpDir);
  const deleted: string[] = [];
  const puts: string[] = [];
  let putCount = 0;
  const flaky: ObjectStorage = {
    kind: 'local',
    async put(key, bytes, contentType) {
      putCount += 1;
      if (putCount === 2) throw new Error('fallo simulado de almacenamiento');
      puts.push(key);
      await storage.put(key, bytes, contentType);
    },
    async get(key) {
      return storage.get(key);
    },
    async delete(key) {
      deleted.push(key);
      await storage.delete(key);
    },
  };

  await assert.rejects(
    createSongFromUpload(db, flaky, userId, {
      file: { bytes: REAL_BYTES, originalName: 'techno01.sloopsong' },
      title: 'Fallo Storage',
      genre: 'Techno',
      cover: null,
    }),
    /fallo simulado de almacenamiento/,
  );

  assert.equal(await songCount(), before);
  assert.equal(puts.length, 1);
  assert.deepEqual(deleted, puts);
  assert.deepEqual(listFiles(tmpDir), filesBefore);
});

test('upload: límites de tamaño del archivo y la portada → 413 sin parsear ni escribir', async () => {
  const before = await songCount();
  const filesBefore = listFiles(tmpDir);
  const base = {
    file: { bytes: REAL_BYTES, originalName: 'techno01.sloopsong' },
    title: 'Demasiado Grande',
    genre: 'Techno',
  };

  const bigFile = new Uint8Array(MAX_SLOOPSONG_BYTES + 1);
  await expectHttpError(
    createSongFromUpload(db, storage, userId, {
      ...base,
      file: { bytes: bigFile, originalName: 'grande.sloopsong' },
    }),
    413,
    'FILE_TOO_LARGE',
  );
  assert.equal(MAX_SLOOPSONG_BYTES, 6 * 1024 * 1024);

  const bigCover = new Uint8Array(MAX_COVER_BYTES + 1);
  bigCover.set(PNG_BYTES.subarray(0, 8));
  await expectHttpError(
    createSongFromUpload(db, storage, userId, {
      ...base,
      cover: { bytes: bigCover, originalName: 'grande.png', mime: 'image/png' },
    }),
    413,
    'FILE_TOO_LARGE',
  );
  assert.equal(MAX_COVER_BYTES, 3 * 1024 * 1024);

  assert.equal(await songCount(), before);
  assert.deepEqual(listFiles(tmpDir), filesBefore);
});

test('upload: renderCoverSvg es determinista, escapa XML y usa paleta del género', () => {
  const a = renderCoverSvg({ title: 'A & B <C>', genre: 'Techno' });
  const b = renderCoverSvg({ title: 'A & B <C>', genre: 'Techno' });
  assert.equal(a, b);
  assert.ok(a.includes('A &amp; B &lt;C&gt;'));
  assert.ok(!a.includes('<C>'));
  assert.ok(a.includes('#00e5a0'));
  const trance = renderCoverSvg({ title: 'A & B <C>', genre: 'Trance' });
  assert.ok(trance.includes('#6ee7ff'));
  assert.notEqual(a, trance);
  const unknown = renderCoverSvg({ title: 'X', genre: 'Inexistente' });
  assert.ok(unknown.includes('#00e5a0'));
});

async function makeQuotaFixture() {
  const qdb = await createPgliteDb(':memory:');
  await migrate(qdb);
  const user = await registerUser(qdb, {
    username: 'quota_user',
    displayName: 'Quota',
    password: 'password-123',
  });
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sloophub-quota-'));
  return { qdb, userId: user.id, storage: createLocalStorage(dir), dir };
}

async function quotaSongCount(qdb: Db): Promise<number> {
  const row = await qdb.one<{ c: number }>('SELECT COUNT(*)::int AS c FROM public.songs');
  return Number(row?.c ?? 0);
}

const HIGH_QUOTA = {
  maxSongsPerUser: 1000,
  maxStorageBytesPerUser: 1024 * 1024 * 1024,
  maxSongsTotal: 1000,
  maxStorageBytesTotal: 1024 * 1024 * 1024,
};

test('cuotas: límite de canciones por usuario → 403 QUOTA_EXCEEDED sin residuos', async () => {
  const fx = await makeQuotaFixture();
  try {
    const quota = { ...HIGH_QUOTA, maxSongsPerUser: 1 };
    await createSongFromUpload(fx.qdb, fx.storage, fx.userId, {
      file: { bytes: REAL_BYTES, originalName: 'techno01.sloopsong' },
      title: 'Cuota Uno',
      genre: 'Techno',
      quota,
    });
    const filesAfterFirst = listFiles(fx.dir);
    const err = await expectHttpError(
      createSongFromUpload(fx.qdb, fx.storage, fx.userId, {
        file: { bytes: REAL_BYTES, originalName: 'techno01.sloopsong' },
        title: 'Cuota Dos',
        genre: 'Techno',
        quota,
      }),
      403,
      'QUOTA_EXCEEDED',
    );
    assert.ok(err.message.includes('1'));
    assert.equal(await quotaSongCount(fx.qdb), 1);
    assert.deepEqual(listFiles(fx.dir), filesAfterFirst);
  } finally {
    await fx.qdb.close();
    fs.rmSync(fx.dir, { recursive: true, force: true });
  }
});

test('cuotas: límite de bytes por usuario → 403 QUOTA_EXCEEDED sin residuos', async () => {
  const fx = await makeQuotaFixture();
  try {
    const quota = { ...HIGH_QUOTA, maxStorageBytesPerUser: 1000 };
    await expectHttpError(
      createSongFromUpload(fx.qdb, fx.storage, fx.userId, {
        file: { bytes: REAL_BYTES, originalName: 'techno01.sloopsong' },
        title: 'Bytes Usuario',
        genre: 'Techno',
        quota,
      }),
      403,
      'QUOTA_EXCEEDED',
    );
    assert.equal(await quotaSongCount(fx.qdb), 0);
    assert.deepEqual(listFiles(fx.dir), []);
  } finally {
    await fx.qdb.close();
    fs.rmSync(fx.dir, { recursive: true, force: true });
  }
});

test('cuotas: límites globales de canciones y de bytes → 403 QUOTA_EXCEEDED sin residuos', async () => {
  const fxSongs = await makeQuotaFixture();
  try {
    const quota = { ...HIGH_QUOTA, maxSongsTotal: 1 };
    await createSongFromUpload(fxSongs.qdb, fxSongs.storage, fxSongs.userId, {
      file: { bytes: REAL_BYTES, originalName: 'techno01.sloopsong' },
      title: 'Global Uno',
      genre: 'Techno',
      quota,
    });
    const filesAfterFirst = listFiles(fxSongs.dir);
    const err = await expectHttpError(
      createSongFromUpload(fxSongs.qdb, fxSongs.storage, fxSongs.userId, {
        file: { bytes: REAL_BYTES, originalName: 'techno01.sloopsong' },
        title: 'Global Dos',
        genre: 'Techno',
        quota,
      }),
      403,
      'QUOTA_EXCEEDED',
    );
    assert.ok(err.message.toLowerCase().includes('global'));
    assert.equal(await quotaSongCount(fxSongs.qdb), 1);
    assert.deepEqual(listFiles(fxSongs.dir), filesAfterFirst);
  } finally {
    await fxSongs.qdb.close();
    fs.rmSync(fxSongs.dir, { recursive: true, force: true });
  }

  const fxBytes = await makeQuotaFixture();
  try {
    const quota = { ...HIGH_QUOTA, maxStorageBytesTotal: 1000 };
    const err = await expectHttpError(
      createSongFromUpload(fxBytes.qdb, fxBytes.storage, fxBytes.userId, {
        file: { bytes: REAL_BYTES, originalName: 'techno01.sloopsong' },
        title: 'Bytes Global',
        genre: 'Techno',
        quota,
      }),
      403,
      'QUOTA_EXCEEDED',
    );
    assert.ok(err.message.toLowerCase().includes('global'));
    assert.equal(await quotaSongCount(fxBytes.qdb), 0);
    assert.deepEqual(listFiles(fxBytes.dir), []);
  } finally {
    await fxBytes.qdb.close();
    fs.rmSync(fxBytes.dir, { recursive: true, force: true });
  }
});
