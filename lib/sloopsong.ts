/**
 * Parser isomorfo del formato de canción de SLOOP (`.sloopsong`, `sloop-song`
 * v1, proyecto FUN6). Sin APIs de Node: funciona en servidor y navegador.
 * Implementado desde el formato documentado de SLOOP 2.8.5.
 */
import {
  DRUM_LANES,
  ENGINE_NAMES,
  FM6_ENGINE,
  GLOBALS,
  STEP_DIVISIONS,
  drumKitName,
  enginePresetName,
} from './sloop/constants';

export class SloopError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(message: string, code = 'INVALID_SLOOPSONG', status = 422) {
    super(message);
    this.name = 'SloopError';
    this.code = code;
    this.status = status;
  }
}

/** 12 motores del firmware 2.8.5 (SLICE no se compila). */
export const ENGINES: readonly string[] = ENGINE_NAMES;

export const SCALES = [
  'Chr',
  'Maj',
  'Min',
  'Dor',
  'Mix',
  'Pen',
  'MPen',
  'Harm',
  'Phry',
  'Lyd',
  'Loc',
  'Mel',
  'Blues',
  'Whole',
  'DimHW',
  'DimWH',
] as const;

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'] as const;
const TRACK_COLORS = ['azul', 'verde', 'amarillo', 'naranja'] as const;
export const SECTION_NAMES = ['A', 'B', 'C', 'D'] as const;
export type SectionScene = (typeof SECTION_NAMES)[number];

const FUN6_MAGIC = 0x46554e36; // "FUN6"
const FUN6_HEADER = 76;
const FUN6_TRACK = 934;
const FUN6_TRACKS = 4;
const FUN6_SIZE = FUN6_HEADER + FUN6_TRACK * FUN6_TRACKS + 4; // 3816
const STEP_BYTES = 10;
const NSTEP = 64;
const NLOCK = 24;
const ALLOWED_OBJECT_IDS = new Set([0, 2, 3, 4, 5]);
const MAX_ORDER_BYTES = 36;
const MAX_FILE_BYTES = 24 * 1024 * 1024;
const BASE64_RE = /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/;

export interface SloopSection {
  name: string;
  bars: number;
}

export interface SloopTrack {
  name: string;
  engine: string;
  color: string;
  length: number;
  /** Intensidad por paso (0 = vacío, 1–3 = activo) a lo largo de `patternLength`. */
  steps: number[];
}

export interface Fun6Lock {
  step: number;
  param: number;
  value: number;
}

export interface SynthStep {
  notes: [number, number, number, number];
  n: number;
  /** 0 NOTE, 1 TIE, 2 REST. */
  time: number;
  flags: number;
  vel: number;
  /** 2 bits por nota (empaquetado, byte crudo). */
  lvl: number;
  /** 2 bits por nota (empaquetado, byte crudo). */
  rat: number;
}

export interface DrumStep {
  /** 16 lanes activos. */
  on: boolean[];
  /** Nivel 0..3 por lane. */
  lvl: number[];
  /** Ratchet 0..3 por lane. */
  rat: number[];
}

export interface DecodedTrack {
  params: number[];
  engineId: number;
  presetIndex: number;
  engineName: string;
  presetName: string;
  foreignEngine: boolean;
  isDrums: boolean;
  length: number;
  div: number;
  divName: string;
  stepsPerBar: number;
  root: number;
  scale: number;
  scaleName: string;
  level: number;
  pan: number;
  mute: boolean;
  fm6PatchSource: 'factory' | 'bank' | 'none' | 'unknown';
  /** 64 pasos synth (vacío en la pista de batería). */
  step: SynthStep[];
  /** 64 pasos de batería (vacío en pistas 0–2). */
  dstep: DrumStep[];
  micro: number[];
  fill: number[];
  locks: Fun6Lock[];
}

export type ExternalResourceKind = 'sample' | 'fm6-bank' | 'usb-kit' | 'syn-kit';

export interface ExternalResource {
  kind: ExternalResourceKind;
  track: number | null;
  detail: string;
}

export interface OrderEntry {
  scene: number;
  sceneName: SectionScene;
  bars: number;
}

export interface SloopProject {
  name: string;
  firmware: string;
  formatVersion: number;
  bpm: number;
  key: string;
  root: number;
  scale: number;
  patternLength: number;
  durationSec: number;
  sections: SloopSection[];
  loop: boolean;
  tracks: SloopTrack[];
  fileBytes: number;
  crc32: number;
}

export interface Fun6Project extends SloopProject {
  globals: number[];
  sel: number;
  drdly: number;
  decodedTracks: DecodedTrack[];
  loopDurationSec: number;
  songDurationSec: number | null;
  orderEntries: OrderEntry[];
  orderLoop: boolean;
  sectionObjects: SectionScene[];
  sectionsPlayable: boolean;
  externalResources: ExternalResource[];
}

export interface SloopObject {
  id: number;
  len: number;
  crc: number;
  data: Uint8Array;
}

export interface ParsedSloopSong {
  format: 'sloop-song';
  version: number;
  name: string;
  firmware: string;
  date: string;
  orderRaw: Uint8Array | null;
  objects: SloopObject[];
  project: Fun6Project;
  sections: Partial<Record<SectionScene, Fun6Project>>;
}

/* ------------------------------------------------------------------ */
/* CRC32 (IEEE) y FNV-1a                                               */
/* ------------------------------------------------------------------ */

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

export function crc32(buf: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) crc = CRC_TABLE[(crc ^ buf[i]!) & 0xff]! ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

export function fnv1a32(buf: Uint8Array): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < buf.length; i++) {
    h ^= buf[i]!;
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

/* ------------------------------------------------------------------ */
/* Base64 estricto propio (isomorfo)                                   */
/* ------------------------------------------------------------------ */

const B64_LOOKUP = (() => {
  const table = new Int16Array(128).fill(-1);
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  for (let i = 0; i < alphabet.length; i++) table[alphabet.charCodeAt(i)] = i;
  return table;
})();

function decodeStrictBase64(value: unknown, what: string, status: number): Uint8Array {
  if (typeof value !== 'string') {
    throw new SloopError(`${what}: se esperaba una cadena base64`, 'INVALID_BASE64', status);
  }
  if (value.length === 0 || value.length % 4 !== 0 || !BASE64_RE.test(value)) {
    throw new SloopError(`${what}: base64 inválido`, 'INVALID_BASE64', status);
  }
  const len = value.length;
  const pad = value.endsWith('==') ? 2 : value.endsWith('=') ? 1 : 0;
  const out = new Uint8Array((len / 4) * 3 - pad);
  let op = 0;
  for (let i = 0; i < len; i += 4) {
    const c0 = B64_LOOKUP[value.charCodeAt(i)] ?? -1;
    const c1 = B64_LOOKUP[value.charCodeAt(i + 1)] ?? -1;
    const last = i + 4 === len;
    const c2 = last && pad >= 2 ? 0 : (B64_LOOKUP[value.charCodeAt(i + 2)] ?? -1);
    const c3 = last && pad >= 1 ? 0 : (B64_LOOKUP[value.charCodeAt(i + 3)] ?? -1);
    if (c0 < 0 || c1 < 0 || c2 < 0 || c3 < 0) {
      throw new SloopError(`${what}: base64 inválido`, 'INVALID_BASE64', status);
    }
    // Bits bajos de relleno deben ser cero (canónico).
    if (last && pad === 1 && (c2 & 0x03) !== 0) {
      throw new SloopError(`${what}: base64 no canónico`, 'INVALID_BASE64', status);
    }
    if (last && pad === 2 && (c1 & 0x0f) !== 0) {
      throw new SloopError(`${what}: base64 no canónico`, 'INVALID_BASE64', status);
    }
    const n = (c0 << 18) | (c1 << 12) | (c2 << 6) | c3;
    if (op < out.length) out[op++] = (n >>> 16) & 0xff;
    if (op < out.length) out[op++] = (n >>> 8) & 0xff;
    if (op < out.length) out[op++] = n & 0xff;
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function clampInt(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, Math.trunc(value)));
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

/* ------------------------------------------------------------------ */
/* Contenedor JSON                                                     */
/* ------------------------------------------------------------------ */

export function parseSloopSong(input: string | Uint8Array): ParsedSloopSong {
  const size = typeof input === 'string' ? input.length : input.length;
  if (size > MAX_FILE_BYTES) {
    throw new SloopError('El archivo es demasiado grande', 'FILE_TOO_LARGE', 413);
  }
  let json: unknown;
  try {
    const text = typeof input === 'string' ? input : new TextDecoder().decode(input);
    json = JSON.parse(text);
  } catch {
    throw new SloopError('El archivo no es un JSON válido', 'INVALID_JSON', 400);
  }
  if (!isRecord(json)) {
    throw new SloopError('El archivo no es un sloop-song válido', 'INVALID_FORMAT', 400);
  }
  if (json.format !== 'sloop-song') {
    throw new SloopError('El archivo no tiene format "sloop-song"', 'INVALID_FORMAT', 400);
  }
  const version = json.version;
  if (typeof version !== 'number' || !Number.isInteger(version) || version < 1) {
    throw new SloopError('Versión de sloop-song no soportada', 'INVALID_VERSION', 400);
  }
  if (!Array.isArray(json.objects) || json.objects.length === 0) {
    throw new SloopError('El sloop-song no contiene objetos', 'MISSING_OBJECTS', 400);
  }

  const seen = new Set<number>();
  const objects: SloopObject[] = [];
  for (const [i, raw] of json.objects.entries()) {
    if (!isRecord(raw)) {
      throw new SloopError(`Objeto ${i}: estructura inválida`, 'INVALID_OBJECT', 400);
    }
    const id = raw.id;
    if (typeof id !== 'number' || !Number.isInteger(id) || !ALLOWED_OBJECT_IDS.has(id)) {
      throw new SloopError(`Objeto ${i}: id no permitido`, 'INVALID_OBJECT_ID', 422);
    }
    if (seen.has(id)) {
      throw new SloopError(`Objeto ${id} duplicado`, 'DUPLICATE_OBJECT', 422);
    }
    seen.add(id);
    const len = raw.len;
    const crc = raw.crc;
    if (typeof len !== 'number' || !Number.isInteger(len) || len < 0) {
      throw new SloopError(`Objeto ${id}: len inválido`, 'INVALID_LEN', 422);
    }
    if (typeof crc !== 'number' || !Number.isInteger(crc) || crc < 0 || crc > 0xffffffff) {
      throw new SloopError(`Objeto ${id}: crc inválido`, 'INVALID_CRC', 422);
    }
    const data = decodeStrictBase64(raw.data, `Objeto ${id}`, 422);
    if (data.length !== len) {
      throw new SloopError(
        `Objeto ${id}: len declarado (${len}) no coincide con los datos (${data.length})`,
        'LEN_MISMATCH',
        422,
      );
    }
    const actual = crc32(data);
    if (actual !== crc) {
      throw new SloopError(
        `Objeto ${id}: CRC32 no coincide (declarado ${crc}, calculado ${actual})`,
        'CRC_MISMATCH',
        422,
      );
    }
    objects.push({ id, len, crc, data });
  }

  const obj0 = objects.find((o) => o.id === 0);
  if (!obj0) {
    throw new SloopError('Falta el objeto de proyecto (id 0)', 'MISSING_PROJECT', 422);
  }

  let orderRaw: Uint8Array | null = null;
  if (json.order !== undefined && json.order !== null) {
    orderRaw = decodeStrictBase64(json.order, 'order', 422);
    if (orderRaw.length !== MAX_ORDER_BYTES) {
      throw new SloopError(
        `order debe medir ${MAX_ORDER_BYTES} bytes (mide ${orderRaw.length})`,
        'INVALID_ORDER',
        422,
      );
    }
    parseOrder(orderRaw); // valida count, loop y entradas
  }

  const name = typeof json.name === 'string' ? json.name.slice(0, 120) : '';
  const firmware = typeof json.firmware === 'string' ? json.firmware.slice(0, 80) : '';
  const date = typeof json.date === 'string' ? json.date.slice(0, 40) : '';

  // Cada sección presente (ids 2..5) debe ser un FUN6 válido.
  const sections: Partial<Record<SectionScene, Fun6Project>> = {};
  const sectionObjects: SectionScene[] = [];
  for (const obj of objects) {
    if (obj.id < 2 || obj.id > 5) continue;
    const scene = SECTION_NAMES[obj.id - 2]!;
    try {
      sections[scene] = decodeProject(obj.data, { name, firmware, version }, null);
    } catch (err) {
      const detail = err instanceof Error ? err.message : 'FUN6 inválido';
      throw new SloopError(`Sección ${scene}: ${detail}`, 'INVALID_SECTION', 422);
    }
    sectionObjects.push(scene);
  }
  sectionObjects.sort();

  const project = parseFun6(obj0.data, obj0.crc, orderRaw, {
    name,
    firmware,
    version,
    sectionObjects,
  });

  return {
    format: 'sloop-song',
    version,
    name,
    firmware,
    date,
    orderRaw,
    objects,
    project,
    sections,
  };
}

/* ------------------------------------------------------------------ */
/* Proyecto FUN6                                                       */
/* ------------------------------------------------------------------ */

interface Order {
  sections: SloopSection[];
  loop: boolean;
  count: number;
}

export function parseOrder(orderRaw: Uint8Array | null): Order {
  if (!orderRaw) {
    return { sections: [], loop: false, count: 0 };
  }
  if (orderRaw.length !== MAX_ORDER_BYTES) {
    throw new SloopError(
      `order debe medir ${MAX_ORDER_BYTES} bytes (mide ${orderRaw.length})`,
      'INVALID_ORDER',
      422,
    );
  }
  const count = orderRaw[0]!;
  if (count < 1 || count > 16) {
    throw new SloopError(`order: count fuera de rango (${count})`, 'INVALID_ORDER', 422);
  }
  const loopByte = orderRaw[1]!;
  if (loopByte > 1) {
    throw new SloopError(`order: loop inválido (${loopByte})`, 'INVALID_ORDER', 422);
  }
  const sections: SloopSection[] = [];
  for (let i = 0; i < count; i++) {
    const scene = orderRaw[4 + i * 2]!;
    const bars = orderRaw[5 + i * 2]!;
    if (scene > 3) {
      throw new SloopError(`order: escena inválida (${scene})`, 'INVALID_ORDER', 422);
    }
    if (bars < 1 || bars > 64) {
      throw new SloopError(`order: compases fuera de rango (${bars})`, 'INVALID_ORDER', 422);
    }
    sections.push({ name: SECTION_NAMES[scene]!, bars });
  }
  return { sections, loop: loopByte === 1, count };
}

function synthStepIntensity(step: SynthStep): number {
  if (step.n === 0) return 0;
  if (step.vel >= 100) return 3;
  if (step.vel >= 60) return 2;
  return 1;
}

function drumStepIntensity(step: DrumStep): number {
  let maxLvl = -1;
  for (let lane = 0; lane < step.on.length; lane++) {
    if (step.on[lane]) maxLvl = Math.max(maxLvl, step.lvl[lane] ?? 0);
  }
  if (maxLvl < 0) return 0;
  return clampInt(1 + maxLvl, 1, 3);
}

function decodeSynthStep(raw: Uint8Array, off: number): SynthStep {
  return {
    notes: [raw[off]!, raw[off + 1]!, raw[off + 2]!, raw[off + 3]!],
    n: raw[off + 4]!,
    time: raw[off + 5]!,
    flags: raw[off + 6]!,
    vel: raw[off + 7]!,
    lvl: raw[off + 8]!,
    rat: raw[off + 9]!,
  };
}

function decodeDrumStep(raw: Uint8Array, off: number): DrumStep {
  const mask = raw[off]! | (raw[off + 1]! << 8);
  const on: boolean[] = new Array<boolean>(16);
  const lvl: number[] = new Array<number>(16);
  const rat: number[] = new Array<number>(16);
  for (let l = 0; l < 16; l++) {
    on[l] = ((mask >> l) & 1) === 1;
    lvl[l] = (raw[off + 2 + (l >> 2)]! >> ((l & 3) * 2)) & 3;
    rat[l] = (raw[off + 6 + (l >> 2)]! >> ((l & 3) * 2)) & 3;
  }
  return { on, lvl, rat };
}

function decodeTrack(raw: Uint8Array, index: number, bpm: number): DecodedTrack {
  const base = FUN6_HEADER + index * FUN6_TRACK;
  const dv = new DataView(raw.buffer, raw.byteOffset + base, FUN6_TRACK);
  const params: number[] = new Array<number>(71);
  for (let i = 0; i < 53; i++) params[i] = dv.getInt16(i * 2, true);
  for (let i = 0; i < 10; i++) params[53 + i] = raw[base + 122 + i]!;
  for (let i = 0; i < 8; i++) params[63 + i] = dv.getInt16(106 + i * 2, true);

  const engineId = raw[base + 132]!;
  const presetIndex = raw[base + 133]!;
  const isDrums = index === 3;
  const foreignEngine = !isDrums && engineId >= ENGINE_NAMES.length;
  const engineName = isDrums ? 'DRUMS' : foreignEngine ? 'DESCONOCIDO' : ENGINE_NAMES[engineId]!;

  const length = clampInt(params[29]!, 1, NSTEP);
  const div = clampInt(params[30]!, 0, STEP_DIVISIONS.length - 1);
  const root = params[25]!;
  const scale = params[26]!;
  const scaleIdx = clampInt(scale, 0, SCALES.length - 1);
  const level = params[0]!;
  const pan = clampInt(params[39]!, -64, 63);
  const mute = params[40]! !== 0;

  const presetName = isDrums
    ? drumKitName(params[63]!)
    : foreignEngine
      ? ''
      : enginePresetName(engineId, presetIndex);

  const ptch = params[70]!;
  let fm6PatchSource: DecodedTrack['fm6PatchSource'] = 'none';
  if (!isDrums && engineId === FM6_ENGINE) {
    if (ptch >= 0 && ptch <= 7) fm6PatchSource = 'factory';
    else if (ptch >= 8 && ptch <= 34) fm6PatchSource = 'bank';
    else fm6PatchSource = 'unknown';
  }

  const step: SynthStep[] = [];
  const dstep: DrumStep[] = [];
  const stepBase = base + 134;
  for (let s = 0; s < NSTEP; s++) {
    const off = stepBase + s * STEP_BYTES;
    if (isDrums) dstep.push(decodeDrumStep(raw, off));
    else step.push(decodeSynthStep(raw, off));
  }

  const micro: number[] = new Array<number>(NSTEP);
  const fill: number[] = new Array<number>(NSTEP);
  const mfBase = base + 774;
  for (let s = 0; s < NSTEP; s++) {
    const m = raw[mfBase + s]!;
    const low = m & 63;
    micro[s] = low >= 32 ? low - 64 : low;
    const fl = (m >> 6) & 3;
    fill[s] = fl === 3 ? 0 : fl;
  }

  const locks: Fun6Lock[] = [];
  const lockBase = base + 838;
  for (let i = 0; i < NLOCK; i++) {
    const o = lockBase + i * 4;
    const stepIdx = raw[o]!;
    const param = raw[o + 1]!;
    if (stepIdx === 0xff || stepIdx >= NSTEP || param >= 71) continue;
    const value = (raw[o + 2]! | (raw[o + 3]! << 8)) << 16 >> 16;
    locks.push({ step: stepIdx, param, value });
  }
  void bpm;

  return {
    params,
    engineId,
    presetIndex,
    engineName,
    presetName,
    foreignEngine,
    isDrums,
    length,
    div,
    divName: STEP_DIVISIONS[div]?.label ?? '',
    stepsPerBar: STEP_DIVISIONS[div]?.stepsPerBar ?? 16,
    root,
    scale,
    scaleName: SCALES[scaleIdx]!,
    level,
    pan,
    mute,
    fm6PatchSource,
    step,
    dstep,
    micro,
    fill,
    locks,
  };
}

/** Globales de textura indexados por etiqueta en `GLOBALS`. */
const G_TXSRC_INDEX = (() => {
  const idx = GLOBALS.findIndex((g) => g.label === 'SRC' && g.names.some((n) => n === 'VINYL'));
  return idx >= 0 ? idx : 37;
})();

function detectExternalResources(
  tracks: DecodedTrack[],
  globals: number[],
): ExternalResource[] {
  const out: ExternalResource[] = [];
  tracks.forEach((t, idx) => {
    if (t.isDrums) {
      const kit = t.params[63]!;
      if (kit >= 37 && kit <= 41) {
        out.push({
          kind: 'usb-kit',
          track: idx,
          detail: `Kit de batería ${drumKitName(kit) || kit} (flash del dispositivo)`,
        });
      } else if (kit >= 42 && kit <= 45) {
        out.push({
          kind: 'syn-kit',
          track: idx,
          detail: `Kit de batería ${drumKitName(kit) || kit} (sintético, no en el archivo)`,
        });
      }
      return;
    }
    if (t.engineId === 4 || t.engineId === 8) {
      const set = t.params[63]!;
      if (set >= 8 && set <= 11) {
        out.push({
          kind: 'sample',
          track: idx,
          detail: `Sample de usuario USR${set - 7} (${t.engineName})`,
        });
      }
    }
    if (t.engineId === FM6_ENGINE && t.params[70]! >= 8) {
      out.push({
        kind: 'fm6-bank',
        track: idx,
        detail: `Parche FM6 de banco B${t.params[70]! - 7}`,
      });
    }
  });
  const tx = globals[G_TXSRC_INDEX];
  if (typeof tx === 'number' && tx >= 7 && tx <= 10) {
    out.push({
      kind: 'sample',
      track: null,
      detail: `Textura de usuario USR${tx - 6}`,
    });
  }
  return out;
}

interface ProjectMeta {
  name: string;
  firmware: string;
  version: number;
  sectionObjects?: SectionScene[];
}

function decodeProject(
  raw: Uint8Array,
  meta: ProjectMeta,
  orderRaw: Uint8Array | null,
): Fun6Project {
  if (raw.length < FUN6_SIZE) {
    throw new SloopError(
      `Proyecto no soportado: se esperaba FUN6 (SLOOP 2.6+) y el objeto 0 mide ${raw.length} bytes`,
      'UNSUPPORTED_PROJECT',
      422,
    );
  }
  const dv = new DataView(raw.buffer, raw.byteOffset, raw.byteLength);
  const magic = dv.getUint32(0, true);
  if (magic !== FUN6_MAGIC) {
    const label = magic === 0x46554e35 ? 'FUN5' : 'desconocido';
    throw new SloopError(
      `Proyecto no soportado (${label}): solo se admite FUN6 (SLOOP 2.6+)`,
      'UNSUPPORTED_PROJECT',
      422,
    );
  }
  const size = dv.getUint32(4, true);
  if (size !== raw.length) {
    throw new SloopError(
      `Cabecera FUN6 incoherente: size ${size} ≠ ${raw.length} bytes`,
      'INVALID_PROJECT_SIZE',
      422,
    );
  }
  const storedFnv = dv.getUint32(raw.length - 4, true);
  const calcFnv = fnv1a32(raw.subarray(0, raw.length - 4));
  if (storedFnv !== calcFnv) {
    throw new SloopError(
      `Proyecto FUN6 corrupto: FNV-1a no coincide (${storedFnv} ≠ ${calcFnv})`,
      'PROJECT_CHECKSUM_MISMATCH',
      422,
    );
  }

  const globals: number[] = new Array<number>(32);
  for (let i = 0; i < 32; i++) globals[i] = dv.getInt16(8 + i * 2, true);
  const sel = raw[72]!;
  const drdly = raw[73]!;

  const bpm = globals[0]!;
  if (bpm < 40 || bpm > 240) {
    throw new SloopError(`BPM fuera de rango (${bpm}); se admite 40–240`, 'INVALID_BPM', 422);
  }

  const decodedTracks = [0, 1, 2, 3].map((t) => decodeTrack(raw, t, bpm));
  const patternLength = Math.max(...decodedTracks.map((t) => t.length));

  const tracks: SloopTrack[] = decodedTracks.map((t, idx) => {
    const intensities: number[] = new Array<number>(patternLength).fill(0);
    for (let s = 0; s < t.length; s++) {
      intensities[s] = t.isDrums
        ? drumStepIntensity(t.dstep[s]!)
        : synthStepIntensity(t.step[s]!);
    }
    return {
      name: t.engineName,
      engine: t.engineName,
      color: TRACK_COLORS[idx]!,
      length: t.length,
      steps: intensities,
    };
  });

  const first = decodedTracks[0]!;
  const rootIdx = ((first.root % 12) + 12) % 12;
  const scaleIdx = clampInt(first.scale, 0, SCALES.length - 1);
  const key = `${NOTE_NAMES[rootIdx]} ${SCALES[scaleIdx]}`;

  let order: Order;
  try {
    order = parseOrder(orderRaw);
  } catch (err) {
    if (err instanceof SloopError) throw err;
    throw new SloopError('order inválido', 'INVALID_ORDER', 422);
  }
  const sections = order.sections;
  const orderEntries: OrderEntry[] = orderRaw
    ? sections.map((s) => ({
        scene: SECTION_NAMES.indexOf(s.name as SectionScene),
        sceneName: s.name as SectionScene,
        bars: s.bars,
      }))
    : [];
  const orderLoop = order.loop;
  const barSec = (4 * 60) / bpm;

  let durationSec: number;
  if (sections.length > 0) {
    const totalBars = sections.reduce((acc, s) => acc + s.bars, 0);
    durationSec = totalBars * barSec;
  } else {
    durationSec = (patternLength / 16) * barSec;
  }

  let maxLoopBars = 0;
  for (const t of decodedTracks) {
    const spb = t.stepsPerBar > 0 ? t.stepsPerBar : 16;
    maxLoopBars = Math.max(maxLoopBars, t.length / spb);
  }
  const loopDurationSec = round2(maxLoopBars * barSec);

  const present = meta.sectionObjects ?? [];
  const sectionsPlayable =
    order.count > 0 && orderEntries.every((e) => present.includes(e.sceneName));
  let songDurationSec: number | null = null;
  if (sectionsPlayable) {
    const totalBars = orderEntries.reduce((acc, e) => acc + e.bars, 0);
    songDurationSec = round2(totalBars * barSec);
  }

  const externalResources = detectExternalResources(decodedTracks, globals);

  return {
    name: meta.name,
    firmware: meta.firmware,
    formatVersion: meta.version,
    bpm,
    key,
    root: rootIdx,
    scale: scaleIdx,
    patternLength,
    durationSec: round2(durationSec),
    sections,
    loop: orderLoop,
    tracks,
    fileBytes: raw.length,
    crc32: 0,
    globals,
    sel,
    drdly,
    decodedTracks,
    loopDurationSec,
    songDurationSec,
    orderEntries,
    orderLoop,
    sectionObjects: [...present],
    sectionsPlayable,
    externalResources,
  };
}

/** Decodifica un proyecto FUN6 completo (sin metadatos del contenedor). */
export function decodeFun6(raw: Uint8Array): Fun6Project {
  return decodeProject(raw, { name: '', firmware: '', version: 0 }, null);
}

export function parseFun6(
  raw: Uint8Array,
  objCrc: number,
  orderRaw: Uint8Array | null,
  meta: ProjectMeta,
): Fun6Project {
  const project = decodeProject(raw, meta, orderRaw);
  project.crc32 = objCrc;
  return project;
}

export interface Fun6RawTrack {
  engineIdx: number;
  presetIdx: number;
  length: number;
  steps: Uint8Array;
  isDrums: boolean;
}

/** Extrae datos crudos de los tracks (usado por el generador de assets y tests). */
export function readFun6Tracks(raw: Uint8Array): Fun6RawTrack[] {
  if (raw.length < FUN6_SIZE) {
    throw new SloopError('El objeto 0 no es un proyecto FUN6', 'UNSUPPORTED_PROJECT', 422);
  }
  const dv = new DataView(raw.buffer, raw.byteOffset, raw.byteLength);
  if (dv.getUint32(0, true) !== FUN6_MAGIC) {
    throw new SloopError('El objeto 0 no es un proyecto FUN6', 'UNSUPPORTED_PROJECT', 422);
  }
  const out: Fun6RawTrack[] = [];
  for (let t = 0; t < FUN6_TRACKS; t++) {
    const base = FUN6_HEADER + t * FUN6_TRACK;
    const length = clampInt(dv.getInt16(base + 29 * 2, true), 1, NSTEP);
    out.push({
      engineIdx: raw[base + 132]!,
      presetIdx: raw[base + 133]!,
      length,
      steps: raw.subarray(base + 134, base + 134 + NSTEP * STEP_BYTES),
      isDrums: t === 3,
    });
  }
  return out;
}

export { DRUM_LANES };
