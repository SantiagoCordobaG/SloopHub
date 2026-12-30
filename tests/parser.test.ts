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
} from '../lib/sloopsong';

const SAMPLE_PATH = path.join(process.cwd(), 'public', 'sample', 'techno01.sloopsong');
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

/* ------------------------------------------------------------------ */
/* Decodificación FUN6 completa                                        */
/* ------------------------------------------------------------------ */

const SAMPLE_B64_0 = (): string => String(cloneDoc(sampleText).objects[0].data);

function docBytes(): Buffer {
  return Buffer.from(SAMPLE_B64_0(), 'base64');
}

function withObject0(doc: Record<string, any>, raw: Uint8Array): Record<string, any> {
  doc.objects[0] = {
    id: 0,
    len: raw.length,
    crc: crc32(raw),
    data: Buffer.from(raw).toString('base64'),
  };
  return doc;
}

function resignFun6(raw: Uint8Array): Uint8Array {
  const out = new Uint8Array(raw);
  const sum = fnv1a32(out.subarray(0, out.length - 4));
  out[out.length - 4] = sum & 0xff;
  out[out.length - 3] = (sum >>> 8) & 0xff;
  out[out.length - 2] = (sum >>> 16) & 0xff;
  out[out.length - 1] = (sum >>> 24) & 0xff;
  return out;
}

function makeOrder(count: number, loop: number, entries: [number, number][]): string {
  const raw = Buffer.alloc(36);
  raw[0] = count;
  raw[1] = loop;
  entries.forEach(([scene, bars], i) => {
    raw[4 + i * 2] = scene;
    raw[5 + i * 2] = bars;
  });
  return raw.toString('base64');
}

test('parser: decodificación FUN6 completa de techno01.sloopsong', () => {
  const parsed = parseSloopSong(new Uint8Array(Buffer.from(sampleText, 'utf8')));
  const p = parsed.project;
  const dt = p.decodedTracks;

  assert.equal(p.bpm, 132);
  assert.equal(p.sel, 3);
  assert.equal(p.drdly, 0);
  assert.equal(p.globals.length, 32);
  assert.equal(p.globals[0], 132);

  assert.deepEqual(
    dt.map((t) => t.engineName),
    ['ANALOG', 'GRAIN', 'SAMPLE', 'DRUMS'],
  );
  assert.deepEqual(
    dt.map((t) => t.engineId),
    [0, 8, 4, 0],
  );
  assert.deepEqual(
    dt.map((t) => t.presetIndex),
    [20, 7, 9, 0],
  );
  assert.deepEqual(
    dt.map((t) => t.length),
    [16, 64, 16, 16],
  );
  assert.deepEqual(
    dt.map((t) => t.div),
    [2, 2, 2, 2],
  );
  assert.ok(dt.every((t) => t.divName === '1/16' && t.stepsPerBar === 16));
  assert.deepEqual(
    dt.map((t) => t.root),
    [4, 4, 4, 0],
  );
  assert.deepEqual(
    dt.map((t) => t.scale),
    [2, 2, 2, 0],
  );
  assert.equal(dt[0]!.scaleName, 'Min');
  assert.deepEqual(
    dt.map((t) => t.level),
    [106, 90, 81, 104],
  );
  assert.ok(dt.every((t) => t.pan === 0 && t.mute === false));

  // Presets de fábrica: pista 3 SAMPLE preset 9 = DEEP BASS; track 0 preset 20 no existe → ''.
  assert.equal(dt[0]!.presetName, '');
  assert.equal(dt[2]!.presetName, 'DEEP BASS');
  assert.equal(dt[3]!.presetName, 'TECHNO');
  assert.equal(dt[3]!.params[63], 17);
  assert.equal(dt[0]!.fm6PatchSource, 'none');
  assert.equal(dt[2]!.fm6PatchSource, 'none');

  // Notas: pista 1 (índice 0) paso 0 nota 45 vel 100; paso 3 nota 45; pasos 1/2 TIE/REST.
  const s0 = dt[0]!.step[0]!;
  assert.equal(s0.n, 1);
  assert.equal(s0.notes[0], 45);
  assert.equal(s0.vel, 100);
  assert.equal(s0.time, 0);
  assert.equal(dt[0]!.step[1]!.time, 1);
  assert.equal(dt[0]!.step[2]!.time, 2);
  const s3 = dt[0]!.step[3]!;
  assert.equal(s3.n, 1);
  assert.equal(s3.notes[0], 45);
  assert.equal(s3.vel, 0);

  // Pista 2 GRAIN: acorde en paso 0; pista 3 SAMPLE: acorde en pasos 0 y 3.
  assert.deepEqual(dt[1]!.step[0]!.notes.slice(0, 3), [64, 67, 71]);
  assert.equal(dt[1]!.step[0]!.n, 3);
  assert.equal(dt[1]!.step.length, 64);
  assert.equal(dt[2]!.step[0]!.n, 3);

  // Batería: paso 0 lanes 0 y 4 activos; 64 pasos decodificados.
  const d0 = dt[3]!.dstep[0]!;
  assert.equal(d0.on.length, 16);
  assert.equal(d0.on[0], true);
  assert.equal(d0.on[4], true);
  assert.equal(d0.on[1], false);
  assert.equal(d0.on[2], false);
  assert.equal(d0.lvl.length, 16);
  assert.equal(d0.rat.length, 16);
  assert.equal(dt[3]!.dstep.length, 64);
  assert.equal(dt[3]!.step.length, 0);
  assert.equal(dt[0]!.dstep.length, 0);

  // Micro-timing, fills y locks.
  assert.ok(dt.every((t) => t.micro.length === 64 && t.fill.length === 64));
  assert.deepEqual(dt[0]!.locks, []);

  // Duraciones y orden.
  assert.equal(p.loopDurationSec, 7.27);
  assert.equal(p.songDurationSec, null);
  assert.equal(p.durationSec, 29.09);
  assert.equal(p.orderLoop, false);
  assert.deepEqual(
    p.orderEntries,
    [
      { scene: 0, sceneName: 'A', bars: 4 },
      { scene: 1, sceneName: 'B', bars: 4 },
      { scene: 2, sceneName: 'C', bars: 4 },
      { scene: 3, sceneName: 'D', bars: 4 },
    ],
  );
  assert.deepEqual(p.sectionObjects, []);
  assert.equal(p.sectionsPlayable, false);
  assert.deepEqual(p.externalResources, []);
  assert.deepEqual(parsed.sections, {});
});

test('parser: sección sintética (objeto 2) + order válido → sections.A y songDurationSec', () => {
  const doc = cloneDoc(sampleText);
  const raw = docBytes();
  doc.objects.push({
    id: 2,
    len: raw.length,
    crc: crc32(raw),
    data: raw.toString('base64'),
  });
  doc.order = makeOrder(1, 0, [[0, 2]]);

  const parsed = parseSloopSong(JSON.stringify(doc));
  const p = parsed.project;
  assert.ok(parsed.sections.A, 'debe exponer la sección A');
  assert.equal(parsed.sections.A.bpm, 132);
  assert.equal(parsed.sections.A.orderEntries.length, 0);
  assert.deepEqual(p.sectionObjects, ['A']);
  assert.equal(p.sectionsPlayable, true);
  assert.equal(p.songDurationSec, 3.64);
  assert.equal(p.loopDurationSec, 7.27);
  assert.equal(p.durationSec, 3.64);
  assert.equal(p.orderLoop, false);
  assert.deepEqual(p.orderEntries, [{ scene: 0, sceneName: 'A', bars: 2 }]);
});

test('parser: objeto de sección con FUN6 corrupto → 422 INVALID_SECTION', () => {
  const doc = cloneDoc(sampleText);
  const bad = new Uint8Array(docBytes());
  bad[200] = bad[200]! ^ 0xff; // rompe el FNV del FUN6, CRC del contenedor correcto
  doc.objects.push({
    id: 2,
    len: bad.length,
    crc: crc32(bad),
    data: Buffer.from(bad).toString('base64'),
  });
  assert.throws(
    () => parseSloopSong(JSON.stringify(doc)),
    (err: unknown) =>
      err instanceof SloopError && err.status === 422 && err.code === 'INVALID_SECTION',
  );
});

test('parser: order inválido (count 0, bars 0, scene 4) → 422 INVALID_ORDER', () => {
  const badOrders = [
    makeOrder(0, 0, []),
    makeOrder(1, 0, [[0, 0]]),
    makeOrder(1, 0, [[4, 2]]),
    makeOrder(1, 2, [[0, 2]]),
    makeOrder(17, 0, []),
  ];
  for (const order of badOrders) {
    const doc = cloneDoc(sampleText);
    doc.order = order;
    assert.throws(
      () => parseSloopSong(JSON.stringify(doc)),
      (err: unknown) =>
        err instanceof SloopError && err.status === 422 && err.code === 'INVALID_ORDER',
      `order debería ser inválido: ${order}`,
    );
  }
});

test('parser: order ausente → orderEntries [] y songDurationSec null', () => {
  const doc = cloneDoc(sampleText);
  delete doc.order;
  const p = parseSloopSong(JSON.stringify(doc)).project;
  assert.deepEqual(p.orderEntries, []);
  assert.equal(p.orderLoop, false);
  assert.equal(p.songDurationSec, null);
  assert.equal(p.sectionsPlayable, false);
  assert.deepEqual(p.sections, []);
  assert.equal(p.loopDurationSec, 7.27);
  assert.equal(p.durationSec, 7.27);
});

test('parser: detección de externalResources (sample USR1, FM6 banco, kit USR1)', () => {
  // Sample USR1 en pista 3 (índice 2, SAMPLE): params[63] = 8.
  {
    const raw = new Uint8Array(docBytes());
    const base = 76 + 2 * 934;
    new DataView(raw.buffer).setInt16(base + 106, 8, true);
    const doc = withObject0(cloneDoc(sampleText), resignFun6(raw));
    const p = parseSloopSong(JSON.stringify(doc)).project;
    assert.equal(p.decodedTracks[2]!.params[63], 8);
    assert.ok(
      p.externalResources.some(
        (r) => r.kind === 'sample' && r.track === 2 && r.detail.includes('USR1'),
      ),
      JSON.stringify(p.externalResources),
    );
  }
  // FM6 con PTCH = 8 (banco) en pista 1 (índice 0): engine 9, params[70] = 8.
  {
    const raw = new Uint8Array(docBytes());
    const base = 76;
    const dv = new DataView(raw.buffer);
    raw[base + 132] = 9;
    dv.setInt16(base + 106 + 7 * 2, 8, true);
    const doc = withObject0(cloneDoc(sampleText), resignFun6(raw));
    const p = parseSloopSong(JSON.stringify(doc)).project;
    assert.equal(p.decodedTracks[0]!.engineId, 9);
    assert.equal(p.decodedTracks[0]!.fm6PatchSource, 'bank');
    assert.ok(
      p.externalResources.some((r) => r.kind === 'fm6-bank' && r.track === 0),
      JSON.stringify(p.externalResources),
    );
  }
  // Kit de usuario 37 (USR1) en pista 4 (índice 3): params[63] = 37.
  {
    const raw = new Uint8Array(docBytes());
    const base = 76 + 3 * 934;
    new DataView(raw.buffer).setInt16(base + 106, 37, true);
    const doc = withObject0(cloneDoc(sampleText), resignFun6(raw));
    const p = parseSloopSong(JSON.stringify(doc)).project;
    assert.equal(p.decodedTracks[3]!.presetName, 'USR1');
    assert.ok(
      p.externalResources.some((r) => r.kind === 'usb-kit' && r.track === 3),
      JSON.stringify(p.externalResources),
    );
  }
  // Kit sintético 42 (SYN1).
  {
    const raw = new Uint8Array(docBytes());
    const base = 76 + 3 * 934;
    new DataView(raw.buffer).setInt16(base + 106, 42, true);
    const doc = withObject0(cloneDoc(sampleText), resignFun6(raw));
    const p = parseSloopSong(JSON.stringify(doc)).project;
    assert.ok(
      p.externalResources.some((r) => r.kind === 'syn-kit' && r.track === 3),
      JSON.stringify(p.externalResources),
    );
  }
});

test('parser: motor foráneo → foreignEngine, DESCONOCIDO y SIN externalResources propias', () => {
  const raw = new Uint8Array(docBytes());
  raw[76 + 132] = 15; // motor inexistente
  const doc = withObject0(cloneDoc(sampleText), resignFun6(raw));
  const p = parseSloopSong(JSON.stringify(doc)).project;
  assert.equal(p.decodedTracks[0]!.foreignEngine, true);
  assert.equal(p.decodedTracks[0]!.engineName, 'DESCONOCIDO');
  assert.equal(p.tracks[0]!.name, 'DESCONOCIDO');
  assert.equal(p.tracks[0]!.engine, 'DESCONOCIDO');
});
