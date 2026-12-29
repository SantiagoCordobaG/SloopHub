/**
 * Parser propio del formato de canción de SLOOP (`.sloopsong`, `sloop-song` v1, proyecto FUN6).
 * Implementado desde la descripción del formato; no contiene código del firmware.
 */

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

export const ENGINES = [
  'ANALOG',
  'DIGITAL',
  'PHASE',
  'LOFI',
  'SAMPLE',
  'VOICE',
  'TRIO',
  'WHEEL',
  'GRAIN',
  'FM6',
  'PHYS',
  'NOISE',
  'SLICE',
] as const;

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

const FUN6_MAGIC = 0x46554e36; // "FUN6"
const FUN6_HEADER = 76;
const FUN6_TRACK = 934;
const FUN6_TRACKS = 4;
const FUN6_SIZE = FUN6_HEADER + FUN6_TRACK * FUN6_TRACKS + 4; // 3816
const STEP_BYTES = 10;
const NSTEP = 64;
const ALLOWED_OBJECT_IDS = new Set([0, 2, 3, 4, 5]);
const MAX_ORDER_BYTES = 36;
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

export interface SloopObject {
  id: number;
  len: number;
  crc: number;
  data: Buffer;
}

export interface ParsedSloopSong {
  format: 'sloop-song';
  version: number;
  name: string;
  firmware: string;
  date: string;
  orderRaw: Buffer | null;
  objects: SloopObject[];
  project: SloopProject;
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
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function decodeStrictBase64(value: unknown, what: string, status: number): Buffer {
  if (typeof value !== 'string') {
    throw new SloopError(`${what}: se esperaba una cadena base64`, 'INVALID_BASE64', status);
  }
  if (value.length === 0 || value.length % 4 !== 0 || !BASE64_RE.test(value)) {
    throw new SloopError(`${what}: base64 inválido`, 'INVALID_BASE64', status);
  }
  const buf = Buffer.from(value, 'base64');
  if (buf.toString('base64') !== value) {
    throw new SloopError(`${what}: base64 no canónico`, 'INVALID_BASE64', status);
  }
  return buf;
}

function i16(buf: Buffer, offset: number): number {
  return buf.readInt16LE(offset);
}

function clampInt(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, Math.trunc(value)));
}

/* ------------------------------------------------------------------ */
/* Validación del contenedor JSON                                      */
/* ------------------------------------------------------------------ */

export function parseSloopSong(input: string | Buffer): ParsedSloopSong {
  if (typeof input === 'string' ? input.length > 24 * 1024 * 1024 : input.length > 24 * 1024 * 1024) {
    throw new SloopError('El archivo es demasiado grande', 'FILE_TOO_LARGE', 413);
  }
  let json: unknown;
  try {
    json = JSON.parse(typeof input === 'string' ? input : input.toString('utf8'));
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

  let orderRaw: Buffer | null = null;
  if (json.order !== undefined && json.order !== null) {
    orderRaw = decodeStrictBase64(json.order, 'order', 422);
    if (orderRaw.length !== MAX_ORDER_BYTES) {
      throw new SloopError(
        `order debe medir ${MAX_ORDER_BYTES} bytes (mide ${orderRaw.length})`,
        'INVALID_ORDER',
        422,
      );
    }
  }

  const name = typeof json.name === 'string' ? json.name.slice(0, 120) : '';
  const firmware = typeof json.firmware === 'string' ? json.firmware.slice(0, 80) : '';
  const date = typeof json.date === 'string' ? json.date.slice(0, 40) : '';

  const project = parseFun6(obj0.data, obj0.crc, orderRaw, { name, firmware, version });

  return {
    format: 'sloop-song',
    version,
    name,
    firmware,
    date,
    orderRaw,
    objects,
    project,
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

export function parseOrder(orderRaw: Buffer | null): Order {
  if (!orderRaw || orderRaw.length < MAX_ORDER_BYTES) {
    return { sections: [], loop: false, count: 0 };
  }
  const count = Math.min(orderRaw[0]!, 16);
  const loop = orderRaw[1] !== 0;
  const sections: SloopSection[] = [];
  for (let i = 0; i < count; i++) {
    const scene = orderRaw[4 + i * 2]!;
    const bars = orderRaw[5 + i * 2]!;
    if (scene > 3 || bars < 1) continue;
    sections.push({ name: 'ABCD'[scene]!, bars: Math.min(bars, 64) });
  }
  return { sections, loop, count };
}

function synthStepIntensity(step: Buffer): number {
  const n = step[4]!;
  if (n === 0) return 0;
  const vel = step[7]!;
  if (vel >= 100) return 3;
  if (vel >= 60) return 2;
  return 1;
}

function drumStepIntensity(step: Buffer): number {
  const on = step.readUInt16LE(0);
  if (on === 0) return 0;
  let maxLvl = 0;
  for (let lane = 0; lane < 4; lane++) {
    if (on & (1 << lane)) maxLvl = Math.max(maxLvl, step[2 + lane] ?? 0);
  }
  return clampInt(1 + maxLvl, 1, 3);
}

export function parseFun6(
  raw: Buffer,
  objCrc: number,
  orderRaw: Buffer | null,
  meta: { name: string; firmware: string; version: number },
): SloopProject {
  if (raw.length < FUN6_SIZE) {
    throw new SloopError(
      `Proyecto no soportado: se esperaba FUN6 (SLOOP 2.6+) y el objeto 0 mide ${raw.length} bytes`,
      'UNSUPPORTED_PROJECT',
      422,
    );
  }
  const magic = raw.readUInt32LE(0);
  if (magic !== FUN6_MAGIC) {
    const label = magic === 0x46554e35 ? 'FUN5' : 'desconocido';
    throw new SloopError(
      `Proyecto no soportado (${label}): solo se admite FUN6 (SLOOP 2.6+)`,
      'UNSUPPORTED_PROJECT',
      422,
    );
  }
  const size = raw.readUInt32LE(4);
  if (size !== raw.length) {
    throw new SloopError(
      `Cabecera FUN6 incoherente: size ${size} ≠ ${raw.length} bytes`,
      'INVALID_PROJECT_SIZE',
      422,
    );
  }
  const storedFnv = raw.readUInt32LE(raw.length - 4);
  const calcFnv = fnv1a32(raw.subarray(0, raw.length - 4));
  if (storedFnv !== calcFnv) {
    throw new SloopError(
      `Proyecto FUN6 corrupto: FNV-1a no coincide (${storedFnv} ≠ ${calcFnv})`,
      'PROJECT_CHECKSUM_MISMATCH',
      422,
    );
  }

  const bpm = i16(raw, 8);
  if (bpm < 40 || bpm > 240) {
    throw new SloopError(`BPM fuera de rango (${bpm}); se admite 40–240`, 'INVALID_BPM', 422);
  }

  const rawTracks: {
    length: number;
    steps: Buffer;
    engineIdx: number;
    root: number;
    scale: number;
  }[] = [];

  for (let t = 0; t < FUN6_TRACKS; t++) {
    const base = FUN6_HEADER + t * FUN6_TRACK;
    const p = (idx: number) => i16(raw, base + idx * 2);
    const length = clampInt(p(29), 1, NSTEP);
    const root = p(25);
    const scale = p(26);
    const engineIdx = raw[base + 132]!;
    const steps = raw.subarray(base + 134, base + 134 + NSTEP * STEP_BYTES);
    rawTracks.push({ length, steps, engineIdx, root, scale });
  }

  const patternLength = Math.max(...rawTracks.map((t) => t.length));

  const tracks: SloopTrack[] = rawTracks.map((t, idx) => {
    const isDrums = idx === 3;
    const engineName = isDrums ? 'DRUMS' : (ENGINES[t.engineIdx] ?? `ENGINE_${t.engineIdx}`);
    const intensities: number[] = new Array<number>(patternLength).fill(0);
    for (let s = 0; s < t.length; s++) {
      const step = t.steps.subarray(s * STEP_BYTES, (s + 1) * STEP_BYTES);
      intensities[s] = isDrums ? drumStepIntensity(step) : synthStepIntensity(step);
    }
    return {
      name: engineName,
      engine: engineName,
      color: TRACK_COLORS[idx]!,
      length: t.length,
      steps: intensities,
    };
  });

  const first = rawTracks[0]!;
  const rootIdx = ((first.root % 12) + 12) % 12;
  const scaleIdx = clampInt(first.scale, 0, SCALES.length - 1);
  const key = `${NOTE_NAMES[rootIdx]} ${SCALES[scaleIdx]}`;

  const order = parseOrder(orderRaw);
  const sections = order.sections;

  let durationSec: number;
  if (sections.length > 0) {
    const totalBars = sections.reduce((acc, s) => acc + s.bars, 0);
    durationSec = (totalBars * 4 * 60) / bpm;
  } else {
    const bars = patternLength / 16;
    durationSec = (bars * 4 * 60) / bpm;
  }

  return {
    name: meta.name,
    firmware: meta.firmware,
    formatVersion: meta.version,
    bpm,
    key,
    root: rootIdx,
    scale: scaleIdx,
    patternLength,
    durationSec: Math.round(durationSec * 100) / 100,
    sections,
    loop: order.loop,
    tracks,
    fileBytes: raw.length,
    crc32: objCrc,
  };
}

export interface Fun6RawTrack {
  engineIdx: number;
  presetIdx: number;
  length: number;
  steps: Buffer;
  isDrums: boolean;
}

/** Extrae datos crudos de los tracks (usado por el generador de assets y tests). */
export function readFun6Tracks(raw: Buffer): Fun6RawTrack[] {
  if (raw.length < FUN6_SIZE || raw.readUInt32LE(0) !== FUN6_MAGIC) {
    throw new SloopError('El objeto 0 no es un proyecto FUN6', 'UNSUPPORTED_PROJECT', 422);
  }
  const out: Fun6RawTrack[] = [];
  for (let t = 0; t < FUN6_TRACKS; t++) {
    const base = FUN6_HEADER + t * FUN6_TRACK;
    out.push({
      engineIdx: raw[base + 132]!,
      presetIdx: raw[base + 133]!,
      length: clampInt(i16(raw, base + 29 * 2), 1, NSTEP),
      steps: raw.subarray(base + 134, base + 134 + NSTEP * STEP_BYTES),
      isDrums: t === 3,
    });
  }
  return out;
}
