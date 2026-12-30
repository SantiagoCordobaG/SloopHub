import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { crc32, decodeFun6, fnv1a32, parseSloopSong } from '../lib/sloopsong';
import { buildSectionState, buildSongEntryState, buildWorkletState } from '../lib/sloop/snapshot';
import { FirmwareAudio } from '../lib/sloop/firmware-audio';

const SAMPLE_PATH = path.join(process.cwd(), 'public', 'sample', 'techno01.sloopsong');
const WASM_PATH = path.join(process.cwd(), 'public', 'sloop', 'sloop-preview.wasm');
const WORKLET_PATH = path.join(process.cwd(), 'public', 'sloop', 'preview-worklet.js');

const sampleText = fs.readFileSync(SAMPLE_PATH, 'utf8');
const wasmBytes = new Uint8Array(fs.readFileSync(WASM_PATH));

interface RefFirmwareAudio {
  sync(state: unknown): void;
  render(left: Float32Array, right: Float32Array): void;
  w: { preview_play(on: number): void };
}

async function compileModule(): Promise<WebAssembly.Module> {
  return WebAssembly.compile(wasmBytes as BufferSource);
}

function renderFrames(
  dsp: { render(l: Float32Array, r: Float32Array): void },
  totalFrames: number,
  block = 512,
): { energy: number; peak: number; finite: boolean } {
  const l = new Float32Array(block);
  const r = new Float32Array(block);
  let energy = 0;
  let peak = 0;
  let finite = true;
  let remaining = totalFrames;
  while (remaining > 0) {
    dsp.render(l, r);
    for (let i = 0; i < block; i++) {
      const lv = l[i]!;
      const rv = r[i]!;
      if (!Number.isFinite(lv) || !Number.isFinite(rv) || Math.abs(lv) > 1 || Math.abs(rv) > 1) {
        finite = false;
      }
      energy += Math.abs(lv) + Math.abs(rv);
      peak = Math.max(peak, Math.abs(lv), Math.abs(rv));
    }
    remaining -= block;
  }
  return { energy, peak, finite };
}

test('sloop-engine: el WASM oficial no tiene imports', async () => {
  const module = await compileModule();
  assert.equal(WebAssembly.Module.imports(module).length, 0);
  assert.ok(WebAssembly.Module.exports(module).some((e) => e.name === 'preview_render'));
});

test('sloop-engine: techno01 suena con el WASM oficial (2 s, muestras finitas y transporte)', async () => {
  const parsed = parseSloopSong(sampleText);
  const state = buildWorkletState(parsed.project);
  const dsp = await FirmwareAudio.create(wasmBytes);
  dsp.sync(state);
  dsp.play(true);
  const stats = renderFrames(dsp, 44100 * 2, 512);
  assert.equal(stats.finite, true, 'muestras finitas y |x| <= 1');
  assert.ok(stats.energy > 1000, `energía ${stats.energy} > 1000`);
  assert.ok(stats.peak > 0.05, `pico ${stats.peak} > 0.05`);

  const { positions } = dsp.transport();
  assert.ok(
    positions[1]! >= 16 && positions[1]! <= 18,
    `positions[1] = ${positions[1]} entre 16 y 18`,
  );
  assert.ok(
    positions[0]! >= 0 && positions[0]! <= 2,
    `positions[0] = ${positions[0]} entre 0 y 2`,
  );
});

test('sloop-engine: paridad bit a bit con FirmwareAudio oficial (44100 frames)', async () => {
  const module = await compileModule();
  const workletUrl = pathToFileURL(WORKLET_PATH).href;
  const mod = (await import(workletUrl)) as {
    FirmwareAudio: new (m: WebAssembly.Module) => RefFirmwareAudio;
  };
  const parsed = parseSloopSong(sampleText);
  const state = buildWorkletState(parsed.project);

  const ours = new FirmwareAudio(module);
  const ref = new mod.FirmwareAudio(module);
  ours.sync(state);
  ref.sync(state);
  ours.play(true);
  ref.w.preview_play(1);

  const block = 512;
  const l1 = new Float32Array(block);
  const r1 = new Float32Array(block);
  const l2 = new Float32Array(block);
  const r2 = new Float32Array(block);
  let total = 0;
  while (total < 44100) {
    ours.render(l1, r1);
    ref.render(l2, r2);
    for (let i = 0; i < block; i++) {
      assert.ok(Object.is(l1[i], l2[i]), `L distinto en frame ${total + i}`);
      assert.ok(Object.is(r1[i], r2[i]), `R distinto en frame ${total + i}`);
    }
    total += block;
  }
});

test('sloop-engine: panic y render extra sin NaN', async () => {
  const parsed = parseSloopSong(sampleText);
  const dsp = await FirmwareAudio.create(wasmBytes);
  dsp.sync(buildWorkletState(parsed.project));
  dsp.play(true);
  renderFrames(dsp, 44100, 512);
  dsp.panic();
  const stats = renderFrames(dsp, 44100, 512);
  assert.equal(stats.finite, true, 'sin NaN tras panic');
});

test('sloop-engine: FM6 factory (motor 9, PTCH 0) suena', async () => {
  const doc = JSON.parse(sampleText) as { objects: { data: string }[] };
  const raw = new Uint8Array(Buffer.from(doc.objects[0]!.data, 'base64'));
  const base = 76;
  raw[base + 132] = 9; // motor FM6 en la pista 1
  new DataView(raw.buffer).setInt16(base + 106 + 7 * 2, 0, true); // P_E7 (PTCH) = 0
  const sum = fnv1a32(raw.subarray(0, raw.length - 4));
  new DataView(raw.buffer).setUint32(raw.length - 4, sum, true);

  const project = decodeFun6(raw);
  assert.equal(project.decodedTracks[0]!.engineId, 9);
  assert.equal(project.decodedTracks[0]!.fm6PatchSource, 'factory');
  assert.equal(project.decodedTracks[0]!.params[70], 0);

  const dsp = await FirmwareAudio.create(wasmBytes);
  dsp.sync(buildWorkletState(project));
  dsp.play(true);
  const stats = renderFrames(dsp, 44100 * 2, 512);
  assert.equal(stats.finite, true);
  assert.ok(stats.energy > 0, `energía FM6 ${stats.energy} > 0`);
});

test('sloop-engine: buildSongEntryState hereda globales del loop salvo DR LVL/REV/DLY', () => {
  const doc = JSON.parse(sampleText) as {
    objects: { id: number; len: number; crc: number; data: string }[];
    [key: string]: unknown;
  };
  const obj0 = doc.objects[0]!;
  const sec = new Uint8Array(Buffer.from(obj0.data, 'base64'));
  const dv = new DataView(sec.buffer, sec.byteOffset, sec.byteLength);
  dv.setInt16(8, 140, true); // g[0] BPM de la sección distinto al del loop (132)
  dv.setInt16(8 + 25 * 2, 111, true); // G_DRLVL
  dv.setInt16(8 + 26 * 2, 222, true); // G_DRREV
  sec[73] = 33; // G_DRDLY de la sección
  new DataView(sec.buffer, sec.byteOffset, sec.byteLength).setUint32(
    sec.length - 4,
    fnv1a32(sec.subarray(0, sec.length - 4)),
    true,
  );
  const secObj = {
    id: 2,
    len: sec.length,
    crc: crc32(sec),
    data: Buffer.from(sec).toString('base64'),
  };
  const order = new Uint8Array(36);
  order[0] = 1;
  order[1] = 0;
  order[4] = 0;
  order[5] = 4;
  const doc2 = {
    ...doc,
    objects: [obj0, secObj],
    order: Buffer.from(order).toString('base64'),
  };
  const parsed = parseSloopSong(JSON.stringify(doc2));
  const loop = buildWorkletState(parsed.project);
  const section = buildSectionState(parsed, 'A');
  const entry = buildSongEntryState(parsed, 'A');
  assert.ok(section && entry);
  assert.equal(loop.g[0], 132);
  assert.equal(section.g[0], 140);
  assert.equal(entry.g[0], 132);
  assert.equal(entry.g[25], 111);
  assert.equal(entry.g[26], 222);
  assert.equal(entry.g[32], 33);
  assert.equal(section.g[25], 111);
  assert.equal(section.g[26], 222);
  assert.equal(section.g[32], 33);
  assert.equal(entry.g[1], loop.g[1]);
  assert.equal(entry.g[32], 33);
  assert.equal(buildSongEntryState(parsed, 'B'), null);
});
