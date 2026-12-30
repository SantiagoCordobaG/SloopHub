/**
 * Render offline (sin DOM ni audio del navegador) del motor SLOOP oficial a WAV.
 * Puro: usa `FirmwareAudio` sobre el WASM vendorizado y `encodeWavPcm16`.
 */
import type { Fun6Project, ParsedSloopSong, SectionScene } from '../sloopsong';
import { FirmwareAudio } from './firmware-audio';
import {
  buildSongEntryState,
  buildWorkletState,
  sectionProject,
  type WorkletState,
} from './snapshot';
import { encodeWavPcm16 } from './wav';

const SAMPLE_RATE = 44100;
const BLOCK = 512;
export const DEFAULT_TAIL_SEC = 2.0;

export type RenderSelection =
  | { kind: 'loop' }
  | { kind: 'section'; scene: SectionScene }
  | { kind: 'song' };

export interface RenderWavOptions {
  tailSec?: number;
  onProgress?: (fraction: number) => void;
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function barSec(project: Fun6Project): number {
  return (4 * 60) / project.bpm;
}

/** Compases del ciclo completo de un proyecto (máximo de sus pistas). */
function loopBars(project: Fun6Project): number {
  let bars = 0;
  for (const t of project.decodedTracks) {
    const spb = t.stepsPerBar > 0 ? t.stepsPerBar : 16;
    bars = Math.max(bars, t.length / spb);
  }
  return bars;
}

/** Duración en segundos de la selección (redondeada a centésimas como el parser). */
export function selectionDurationSec(parsed: ParsedSloopSong, sel: RenderSelection): number {
  const project = parsed.project;
  if (sel.kind === 'loop') return project.loopDurationSec;
  if (sel.kind === 'section') {
    const sec = sectionProject(parsed, sel.scene);
    if (!sec) throw new Error(`La sección ${sel.scene} no existe en este archivo.`);
    const entry = project.orderEntries.find((e) => e.sceneName === sel.scene);
    if (entry) return round2(entry.bars * barSec(project));
    return sec.loopDurationSec;
  }
  if (!project.sectionsPlayable || project.songDurationSec === null) {
    throw new Error('Esta canción no tiene un orden reproducible con todas sus secciones presentes.');
  }
  return project.songDurationSec;
}

interface Segment {
  state: WorkletState;
  frames: number;
}

function buildSegments(parsed: ParsedSloopSong, sel: RenderSelection): Segment[] {
  const project = parsed.project;
  if (sel.kind === 'loop') {
    return [
      {
        state: buildWorkletState(project),
        frames: Math.round(loopBars(project) * barSec(project) * SAMPLE_RATE),
      },
    ];
  }
  if (sel.kind === 'section') {
    const sec = sectionProject(parsed, sel.scene);
    if (!sec) throw new Error(`La sección ${sel.scene} no existe en este archivo.`);
    const entry = project.orderEntries.find((e) => e.sceneName === sel.scene);
    const frames = entry
      ? Math.round(entry.bars * barSec(project) * SAMPLE_RATE)
      : Math.round(loopBars(sec) * barSec(sec) * SAMPLE_RATE);
    return [{ state: buildWorkletState(sec), frames }];
  }
  if (!project.sectionsPlayable || project.songDurationSec === null) {
    throw new Error('Esta canción no tiene un orden reproducible con todas sus secciones presentes.');
  }
  const bar = barSec(project);
  return project.orderEntries.map((entry) => {
    // Mismo estado que la reproducción en modo Canción (globales del loop base,
    // salvo G_DRLVL/G_DRREV/G_DRDLY de la sección).
    const state = buildSongEntryState(parsed, entry.sceneName);
    if (!state) throw new Error(`La sección ${entry.sceneName} del orden no existe en el archivo.`);
    return {
      state,
      frames: Math.round(entry.bars * bar * SAMPLE_RATE),
    };
  });
}

/**
 * Renderiza la selección con el WASM oficial y devuelve un WAV PCM 16-bit
 * estéreo a 44,1 kHz. Añade una cola con fade-out lineal (`tailSec`, 2 s).
 */
export async function renderWav(
  parsed: ParsedSloopSong,
  sel: RenderSelection,
  wasmBytes: Uint8Array,
  opts: RenderWavOptions = {},
): Promise<Uint8Array> {
  const tailFrames = Math.max(0, Math.round((opts.tailSec ?? DEFAULT_TAIL_SEC) * SAMPLE_RATE));
  const segments = buildSegments(parsed, sel);
  const bodyFrames = segments.reduce((acc, s) => acc + s.frames, 0);
  const totalFrames = bodyFrames + tailFrames;
  const left = new Float32Array(totalFrames);
  const right = new Float32Array(totalFrames);

  const dsp = await FirmwareAudio.create(wasmBytes);
  let offset = 0;
  opts.onProgress?.(0);
  for (const segment of segments) {
    dsp.sync(segment.state);
    dsp.panic();
    dsp.play(false);
    dsp.play(true);
    let done = 0;
    while (done < segment.frames) {
      const n = Math.min(BLOCK, segment.frames - done);
      dsp.render(left.subarray(offset, offset + n), right.subarray(offset, offset + n));
      done += n;
      offset += n;
      if (segment.frames > 0) opts.onProgress?.(offset / totalFrames);
    }
  }

  if (tailFrames > 0) {
    const tmpL = new Float32Array(BLOCK);
    const tmpR = new Float32Array(BLOCK);
    let done = 0;
    while (done < tailFrames) {
      const n = Math.min(BLOCK, tailFrames - done);
      dsp.render(tmpL.subarray(0, n), tmpR.subarray(0, n));
      for (let i = 0; i < n; i++) {
        const idx = done + i;
        const gain = 1 - idx / tailFrames;
        left[offset + idx] = tmpL[i]! * gain;
        right[offset + idx] = tmpR[i]! * gain;
      }
      done += n;
    }
    offset += tailFrames;
  }
  opts.onProgress?.(1);
  return encodeWavPcm16(left, right, SAMPLE_RATE);
}
