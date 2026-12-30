import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { parseSloopSong, type ParsedSloopSong } from '../lib/sloopsong';
import { selectionDurationSec, renderWav } from '../lib/sloop/render';
import { encodeWavPcm16 } from '../lib/sloop/wav';

const SAMPLE_PATH = path.join(process.cwd(), 'public', 'sample', 'techno01.sloopsong');
const WASM_PATH = path.join(process.cwd(), 'public', 'sloop', 'sloop-preview.wasm');
const SR = 44100;

const sampleText = fs.readFileSync(SAMPLE_PATH, 'utf8');
const wasmBytes = new Uint8Array(fs.readFileSync(WASM_PATH));
const base = parseSloopSong(sampleText);
const barSec = (4 * 60) / base.project.bpm;

interface RawObject {
  id: number;
  len: number;
  crc: number;
  data: string;
}

interface RawDoc {
  format: string;
  version: number;
  order?: string;
  objects: RawObject[];
  [key: string]: unknown;
}

function makeOrder(entries: { scene: number; bars: number }[], loop = false): string {
  const bytes = new Uint8Array(36);
  bytes[0] = entries.length;
  bytes[1] = loop ? 1 : 0;
  entries.forEach((e, i) => {
    bytes[4 + i * 2] = e.scene;
    bytes[5 + i * 2] = e.bars;
  });
  return Buffer.from(bytes).toString('base64');
}

function syntheticSong(
  sectionIds: number[],
  entries: { scene: number; bars: number }[],
): ParsedSloopSong {
  const doc = JSON.parse(sampleText) as RawDoc;
  const obj0 = doc.objects[0]!;
  const objects: RawObject[] = [obj0];
  for (const id of sectionIds) objects.push({ ...obj0, id });
  doc.objects = objects;
  doc.order = makeOrder(entries);
  return parseSloopSong(JSON.stringify(doc));
}

function wavInfo(bytes: Uint8Array): {
  frames: number;
  durationSec: number;
  rms: number;
  finite: boolean;
} {
  const text = (off: number, len: number) =>
    String.fromCharCode(...bytes.subarray(off, off + len));
  assert.equal(text(0, 4), 'RIFF');
  assert.equal(text(8, 4), 'WAVE');
  assert.equal(text(12, 4), 'fmt ');
  assert.equal(text(36, 4), 'data');
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const channels = dv.getUint16(22, true);
  const rate = dv.getUint32(24, true);
  const bits = dv.getUint16(34, true);
  const dataSize = dv.getUint32(40, true);
  assert.equal(channels, 2);
  assert.equal(rate, SR);
  assert.equal(bits, 16);
  const frames = dataSize / 4;
  assert.equal(bytes.length, 44 + dataSize);
  let sumSq = 0;
  let finite = true;
  for (let i = 0; i < frames * 2; i++) {
    const s = dv.getInt16(44 + i * 2, true) / 32768;
    if (!Number.isFinite(s)) finite = false;
    sumSq += s * s;
  }
  return { frames, durationSec: frames / SR, rms: Math.sqrt(sumSq / (frames * 2)), finite };
}

test('wav: encodeWavPcm16 escribe cabecera RIFF/WAVE PCM 16-bit estéreo', () => {
  const left = new Float32Array([0, 0.5, -0.5, 2]);
  const right = new Float32Array([1, -2, 0.25, 0]);
  const bytes = encodeWavPcm16(left, right, 44100);
  assert.equal(bytes.length, 44 + 4 * 4);
  const info = wavInfo(bytes);
  assert.equal(info.frames, 4);
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  assert.equal(dv.getUint16(20, true), 1);
  assert.equal(dv.getUint16(22, true), 2);
  assert.equal(dv.getUint32(24, true), 44100);
  assert.equal(dv.getUint16(34, true), 16);
  assert.equal(dv.getUint32(4, true), 36 + 16);
  assert.equal(dv.getUint32(40, true), 16);
  assert.equal(dv.getInt16(44, true), 0);
  assert.equal(dv.getInt16(46, true), 32767);
  assert.equal(dv.getInt16(48, true), 16384);
  assert.equal(dv.getInt16(50, true), -32768);
  assert.equal(dv.getInt16(52, true), -16384);
  assert.equal(dv.getInt16(54, true), 8192);
  assert.equal(dv.getInt16(56, true), 32767);
});

test('render: selectionDurationSec de techno01 (loop 7.27; song lanza)', () => {
  assert.equal(selectionDurationSec(base, { kind: 'loop' }), 7.27);
  assert.throws(
    () => selectionDurationSec(base, { kind: 'song' }),
    /orden reproducible/,
  );
});

test('render: techno01 loop produce WAV válido con 4 compases exactos + 2 s', async () => {
  const wav = await renderWav(base, { kind: 'loop' }, wasmBytes);
  const info = wavInfo(wav);
  const expectedFrames = Math.round(4 * (240 / 132) * SR) + Math.round(2 * SR);
  assert.ok(
    Math.abs(info.frames - expectedFrames) <= 2,
    `frames ${info.frames} ≈ ${expectedFrames}`,
  );
  assert.ok(Math.abs(info.durationSec - expectedFrames / SR) <= 2 / SR + 1e-9);
  assert.ok(info.rms > 0.001, `RMS ${info.rms} > 0.001`);
  assert.equal(info.finite, true);
});

test('render: sección sintética (A, 2 compases exactos) + 2 s y suena', async () => {
  const parsed = syntheticSong([2], [{ scene: 0, bars: 2 }]);
  assert.equal(parsed.project.sectionsPlayable, true);
  assert.equal(selectionDurationSec(parsed, { kind: 'section', scene: 'A' }), 3.64);
  const wav = await renderWav(parsed, { kind: 'section', scene: 'A' }, wasmBytes);
  const info = wavInfo(wav);
  const expectedFrames = Math.round(2 * barSec * SR) + Math.round(2 * SR);
  assert.ok(
    Math.abs(info.frames - expectedFrames) <= 1,
    `frames ${info.frames} ≈ ${expectedFrames}`,
  );
  assert.ok(Math.abs(info.durationSec - expectedFrames / SR) <= 1 / SR + 1e-9);
  assert.ok(info.rms > 0.001, `RMS ${info.rms} > 0.001`);
  assert.equal(info.finite, true);
});

test('render: canción con 2 entradas (A 1 compás + B 1 compás) dura 2*barSec + 2 s', async () => {
  const parsed = syntheticSong([2, 3], [
    { scene: 0, bars: 1 },
    { scene: 1, bars: 1 },
  ]);
  assert.equal(parsed.project.sectionsPlayable, true);
  assert.equal(parsed.project.orderEntries.length, 2);
  assert.equal(selectionDurationSec(parsed, { kind: 'song' }), Math.round(2 * barSec * 100) / 100);
  const wav = await renderWav(parsed, { kind: 'song' }, wasmBytes);
  const info = wavInfo(wav);
  const expectedFrames = Math.round((2 * barSec + 2) * SR);
  assert.ok(
    Math.abs(info.frames - expectedFrames) <= 1,
    `frames ${info.frames} ≈ ${expectedFrames}`,
  );
  assert.ok(Math.abs(info.durationSec - (2 * barSec + 2)) <= 1 / SR + 1e-9);
  assert.ok(info.rms > 0.001, `RMS ${info.rms} > 0.001`);
  assert.equal(info.finite, true);
});
