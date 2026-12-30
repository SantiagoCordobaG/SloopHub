/**
 * Helpers puros de transporte del reproductor nativo SLOOP compartidos por
 * `PlayerProvider` y `SloopPlayer`. Sin DOM ni APIs de Node.
 */
import {
  buildSectionState,
  buildSongEntryState,
  buildWorkletState,
  type WorkletState,
} from './snapshot';
import { selectionDurationSec, type RenderSelection } from './render';
import type { Fun6Project, ParsedSloopSong, SectionScene } from '../sloopsong';

export type PlaybackStatus = 'ready' | 'playing' | 'paused' | 'stopped' | 'ended' | 'error';

export type TrackMute = [boolean, boolean, boolean, boolean];

export const SECTION_ORDER: readonly SectionScene[] = ['A', 'B', 'C', 'D'];

/** Duración de un compás (4 negras) en segundos según el BPM del proyecto. */
export function barSec(project: Fun6Project): number {
  return (4 * 60) / project.bpm;
}

/** Aplica mute por pista (parámetro 40) y máscara de solo al estado del worklet. */
export function applyMix(state: WorkletState, muted: readonly boolean[], solo: number): WorkletState {
  return {
    ...state,
    solo: solo & 0x0f,
    tracks: state.tracks.map((t, i) => ({
      ...t,
      p: t.p.map((v, pi) => (pi === 40 ? (muted[i] ? 1 : 0) : v)),
    })),
  };
}

/** Estado del worklet para la selección activa (loop, sección o entrada de canción). */
export function stateForSelection(
  parsed: ParsedSloopSong,
  sel: RenderSelection,
  entryIdx: number,
  muted: readonly boolean[],
  solo: number,
): WorkletState | null {
  let state: WorkletState | null = null;
  if (sel.kind === 'loop') {
    state = buildWorkletState(parsed.project);
  } else if (sel.kind === 'section') {
    state = buildSectionState(parsed, sel.scene) ?? buildWorkletState(parsed.project);
  } else {
    const entries = parsed.project.orderEntries;
    const entry = entries[entryIdx] ?? entries[0];
    if (entry) state = buildSongEntryState(parsed, entry.sceneName);
    if (!state) state = buildWorkletState(parsed.project);
  }
  return state ? applyMix(state, muted, solo) : null;
}

/** Duración de la selección con fallback a la duración del loop base. */
export function safeDuration(parsed: ParsedSloopSong, sel: RenderSelection): number {
  try {
    return selectionDurationSec(parsed, sel);
  } catch {
    return parsed.project.loopDurationSec;
  }
}

/** Tiempo local dentro de la selección a partir del tiempo bruto del motor. */
export function localElapsed(parsed: ParsedSloopSong, sel: RenderSelection, raw: number): number {
  const total = safeDuration(parsed, sel);
  if (total <= 0) return 0;
  if (sel.kind === 'song') {
    if (parsed.project.orderLoop) return ((raw % total) + total) % total;
    return Math.min(Math.max(0, raw), total);
  }
  return ((raw % total) + total) % total;
}

/** Proyecto activo (loop, sección o entrada de canción) para una selección. */
export function activeProjectFor(
  parsed: ParsedSloopSong,
  sel: RenderSelection,
  entryIdx: number,
): Fun6Project | null {
  if (sel.kind === 'loop') return parsed.project;
  if (sel.kind === 'section') return parsed.sections[sel.scene] ?? null;
  const entries = parsed.project.orderEntries;
  const entry = entries[entryIdx] ?? entries[0];
  return entry ? (parsed.sections[entry.sceneName] ?? null) : null;
}

/** Compases del loop base (máximo de compases entre las pistas). */
export function loopBars(project: Fun6Project): number {
  let bars = 0;
  for (const t of project.decodedTracks) {
    const spb = t.stepsPerBar > 0 ? t.stepsPerBar : 16;
    bars = Math.max(bars, t.length / spb);
  }
  return bars;
}

/** Compases de una sección (del orden del proyecto o del loop de la sección). */
export function sectionBars(parsed: ParsedSloopSong, scene: SectionScene): number {
  const entry = parsed.project.orderEntries.find((e) => e.sceneName === scene);
  if (entry) return entry.bars;
  const sec = parsed.sections[scene];
  return sec ? loopBars(sec) : 0;
}

export function selectionSuffix(sel: RenderSelection): string {
  if (sel.kind === 'section') return `scene-${sel.scene.toLowerCase()}`;
  return sel.kind;
}

export function selectionLabel(sel: RenderSelection): string {
  if (sel.kind === 'loop') return 'Loop';
  if (sel.kind === 'section') return `Sección ${sel.scene}`;
  return 'Canción';
}

/** Mute inicial por pista a partir de `params[40]` de cada pista decodificada. */
export function initialTrackMute(project: Fun6Project): TrackMute {
  const muted: TrackMute = [false, false, false, false];
  for (let i = 0; i < 4; i++) {
    muted[i] = (project.decodedTracks[i]?.params[40] ?? 0) !== 0;
  }
  return muted;
}
