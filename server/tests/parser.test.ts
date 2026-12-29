import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  SloopError,
  crc32,
  fnv1a32,
  parseSloopSong,
  type ParsedSloopSong,
} from '../sloopsong.js';
import { findRepoRoot } from '../config.js';

const SAMPLE_PATH = path.join(findRepoRoot(), 'public', 'sample', 'techno01.sloopsong');
const sampleText = fs.readFileSync(SAMPLE_PATH, 'utf8');

function cloneDoc(text: string): Record<string, any> {
  return JSON.parse(text) as Record<string, any>;
}

test('parser: techno01.sloopsong produce BPM, pistas, secciones y patrón esperados', () => {
  const parsed: ParsedSloopSong = parseSloopSong(sampleText);
  const p = parsed.project;

  assert.equal(parsed.format, 'sloop-song');
  assert.equal(p.formatVersion, 1);
  assert.equal(p.bpm, 132);
  assert.equal(p.key, 'E Min');
  assert.equal(p.patternLength, 64);
  assert.equal(p.fileBytes, 3816);
  assert.deepEqual(
    p.tracks.map((t) => [t.name, t.color]),
    [
      ['ANALOG', 'azul'],
      ['GRAIN', 'verde'],
      ['SAMPLE', 'amarillo'],
      ['DRUMS', 'naranja'],
    ],
  );
  assert.deepEqual(
    p.tracks.map((t) => t.length),
    [16, 64, 16, 16],
  );
  for (const track of p.tracks) {
    assert.equal(track.steps.length, 64);
    assert.ok(track.steps.every((v) => v >= 0 && v <= 3));
    assert.ok(track.steps.some((v) => v > 0), `${track.name} debería tener pasos activos`);
  }
  assert.deepEqual(p.sections, [
    { name: 'A', bars: 4 },
    { name: 'B', bars: 4 },
    { name: 'C', bars: 4 },
    { name: 'D', bars: 4 },
  ]);
  assert.equal(p.durationSec, 29.09);
  assert.equal(p.firmware, 'FELUCCA SLOOP 2.8.5');
});

test('parser: CRC32 alterado se rechaza con error tipado 422', () => {
  const doc = cloneDoc(sampleText);
  const data: string = doc.objects[0].data;
  // Cambia un byte del base64 manteniendo la longitud y el CRC declarado.
  const first = data[0] === 'A' ? 'B' : 'A';
  doc.objects[0].data = first + data.slice(1);

  assert.throws(
    () => parseSloopSong(JSON.stringify(doc)),
    (err: unknown) => {
      assert.ok(err instanceof SloopError);
      assert.equal(err.status, 422);
      assert.equal(err.code, 'CRC_MISMATCH');
      return true;
    },
  );
});

test('parser: JSON que no es sloop-song → 400 INVALID_FORMAT', () => {
  assert.throws(
    () => parseSloopSong(JSON.stringify({ format: 'otra-cosa', version: 1, objects: [] })),
    (err: unknown) => err instanceof SloopError && err.status === 400 && err.code === 'INVALID_FORMAT',
  );
  assert.throws(
    () => parseSloopSong('no es json'),
    (err: unknown) => err instanceof SloopError && err.status === 400 && err.code === 'INVALID_JSON',
  );
});

test('parser: objeto FUN6 estructuralmente válido con CRC correcto pasa; FUN5 → 422', () => {
  const raw = Buffer.alloc(3816);
  raw.writeUInt32LE(0x46554e36, 0);
  raw.writeUInt32LE(3816, 4);
  raw.writeInt16LE(120, 8); // BPM
  for (let t = 0; t < 4; t++) {
    const base = 76 + t * 934;
    raw.writeInt16LE(16, base + 29 * 2);
  }
  raw.writeUInt32LE(fnv1a32(raw.subarray(0, raw.length - 4)), raw.length - 4);
  const doc = {
    format: 'sloop-song',
    version: 1,
    name: 'Test',
    firmware: 'FELUCCA SLOOP 2.8.5',
    objects: [{ id: 0, len: raw.length, crc: crc32(raw), data: raw.toString('base64') }],
  };
  const parsed = parseSloopSong(JSON.stringify(doc));
  assert.equal(parsed.project.bpm, 120);
  assert.equal(parsed.project.sections.length, 0);

  const fun5 = Buffer.from(raw);
  fun5.writeUInt32LE(0x46554e35, 0);
  fun5.writeUInt32LE(fnv1a32(fun5.subarray(0, fun5.length - 4)), fun5.length - 4);
  const fun5Doc = {
    ...doc,
    objects: [{ id: 0, len: fun5.length, crc: crc32(fun5), data: fun5.toString('base64') }],
  };
  assert.throws(
    () => parseSloopSong(JSON.stringify(fun5Doc)),
    (err: unknown) => err instanceof SloopError && err.status === 422 && err.code === 'UNSUPPORTED_PROJECT',
  );
});

test('parser: order con longitud incorrecta → 422 y objeto de id no permitido → 422', () => {
  const doc = cloneDoc(sampleText);
  doc.order = Buffer.alloc(8).toString('base64');
  assert.throws(
    () => parseSloopSong(JSON.stringify(doc)),
    (err: unknown) => err instanceof SloopError && err.status === 422 && err.code === 'INVALID_ORDER',
  );

  const doc2 = cloneDoc(sampleText);
  doc2.objects.push({ id: 7, len: 0, crc: crc32(Buffer.alloc(0)), data: '' });
  assert.throws(
    () => parseSloopSong(JSON.stringify(doc2)),
    (err: unknown) => err instanceof SloopError && err.status === 422 && err.code === 'INVALID_OBJECT_ID',
  );
});

test('parser: len incoherente, base64 inválido y FNV del proyecto alterado → 422', () => {
  const doc = cloneDoc(sampleText);
  doc.objects[0].len = 100;
  assert.throws(
    () => parseSloopSong(JSON.stringify(doc)),
    (err: unknown) => err instanceof SloopError && err.code === 'LEN_MISMATCH',
  );

  const badB64 = cloneDoc(sampleText);
  badB64.objects[0].data = '***' + String(badB64.objects[0].data).slice(3);
  assert.throws(
    () => parseSloopSong(JSON.stringify(badB64)),
    (err: unknown) => err instanceof SloopError && err.code === 'INVALID_BASE64',
  );

  const raw = Buffer.from(Buffer.from(cloneDoc(sampleText).objects[0].data, 'base64'));
  raw[raw.length - 1] = raw[raw.length - 1]! ^ 0xff; // altera FNV, CRC recalculado
  const doc3 = cloneDoc(sampleText);
  doc3.objects[0].crc = crc32(raw);
  doc3.objects[0].data = raw.toString('base64');
  assert.throws(
    () => parseSloopSong(JSON.stringify(doc3)),
    (err: unknown) => err instanceof SloopError && err.status === 422 && err.code === 'PROJECT_CHECKSUM_MISMATCH',
  );
});
