/**
 * Traduce un proyecto FUN6 decodificado al estado que consume `FirmwareAudio.sync`
 * (`public/sloop/preview-worklet.js`). Puro, sin DOM ni APIs de Node.
 */
import {
  ENGINE_NAMES,
  FM6_ENGINE,
  FM6_FACTORY_PK,
  FM6_INIT_PK,
  G_DRDLY,
  G_DRLVL,
  G_DRREV,
  G_DEFAULTS,
  engineEditDefault,
  TRACK_PARAMS,
} from './constants';
import type {
  DrumStep,
  Fun6Project,
  ParsedSloopSong,
  SectionScene,
  SynthStep,
} from '../sloopsong';

export interface WorkletSynthStep {
  notes: number[];
  n: number;
  time: number;
  flags: number;
  vel: number;
  lvl: number;
  rat: number;
}

export interface WorkletDrumStep {
  /** Máscara de 16 bits: bit `l` = lane activo. */
  on: number;
  lvl: number[];
  rat: number[];
}

export interface WorkletLock {
  step: number;
  param: number;
  value: number;
}

export interface WorkletTrack {
  engine: number;
  preset: number;
  drum?: boolean;
  fm6: number[];
  p: number[];
  step: WorkletSynthStep[];
  dstep: WorkletDrumStep[];
  micro: number[];
  fill: number[];
  locks: WorkletLock[];
}

export interface WorkletState {
  tracks: WorkletTrack[];
  g: number[];
  sel: number;
  solo: number;
  samples?: Uint8Array[];
  kits?: Uint8Array[];
}

/** Motor/preset de reserva para pistas con motor de otro firmware (TRK_DEF de ui.c). */
const TRK_DEF: readonly { engine: number; preset: number }[] = [
  { engine: 0, preset: 0 },
  { engine: 1, preset: 0 },
  { engine: 4, preset: 5 },
];

const NSTEP = 64;
const NLOCK = 24;

function emptySynthStep(): WorkletSynthStep {
  return { notes: [0, 0, 0, 0], n: 0, time: 2, flags: 0, vel: 0, lvl: 0, rat: 0 };
}

function synthStepFrom(step: SynthStep): WorkletSynthStep {
  return {
    notes: [...step.notes],
    n: step.n,
    time: step.time,
    flags: step.flags,
    vel: step.vel,
    lvl: step.lvl,
    rat: step.rat,
  };
}

function drumStepFrom(step: DrumStep): WorkletDrumStep {
  let on = 0;
  for (let l = 0; l < 16; l++) if (step.on[l]) on |= 1 << l;
  return { on, lvl: [...step.lvl], rat: [...step.rat] };
}

/** Valores por defecto de los 71 parámetros de una pista con motor foráneo. */
function defaultParams(engine: number): number[] {
  const p: number[] = new Array<number>(71);
  for (let i = 0; i < 63; i++) p[i] = TRACK_PARAMS[i]?.def ?? 0;
  for (let i = 0; i < 8; i++) p[63 + i] = engineEditDefault(engine, i);
  return p;
}

function packFill(fill: number[]): number[] {
  const packed: number[] = new Array<number>(16).fill(0);
  for (let i = 0; i < NSTEP; i++) {
    const v = (fill[i] ?? 0) & 3;
    packed[i >> 2] = packed[i >> 2]! | (v << ((i & 3) * 2));
  }
  return packed;
}

function fm6Patch(engine: number, p: number[]): number[] {
  if (engine === FM6_ENGINE) {
    const ptch = p[70] ?? 0;
    if (ptch >= 0 && ptch < FM6_FACTORY_PK.length) {
      return [...FM6_FACTORY_PK[ptch]!];
    }
  }
  return [...FM6_INIT_PK];
}

export function buildWorkletState(project: Fun6Project): WorkletState {
  const g: number[] = [...G_DEFAULTS];
  for (let i = 0; i < 32 && i < g.length; i++) g[i] = project.globals[i] ?? g[i]!;
  g[32] = project.drdly;

  const tracks: WorkletTrack[] = project.decodedTracks.map((t, k) => {
    const isDrums = k === 3;
    if (isDrums) {
      return {
        engine: 0,
        preset: 0,
        drum: true,
        fm6: fm6Patch(0, t.params),
        p: [...t.params],
        step: Array.from({ length: NSTEP }, emptySynthStep),
        dstep: t.dstep.slice(0, NSTEP).map(drumStepFrom),
        micro: [...t.micro],
        fill: packFill(t.fill),
        locks: t.locks.slice(0, NLOCK).map((l) => ({ ...l })),
      };
    }

    // Motor de otro firmware: el firmware usa TRK_DEF y los parámetros por defecto
    // (el preset de fábrica exacto no está en tables.json; se usan los defaults).
    if (t.foreignEngine) {
      const def = TRK_DEF[k] ?? { engine: 0, preset: 0 };
      const p = defaultParams(def.engine);
      return {
        engine: def.engine,
        preset: def.preset,
        fm6: fm6Patch(def.engine, p),
        p,
        step: t.step.slice(0, NSTEP).map(synthStepFrom),
        dstep: [],
        micro: [...t.micro],
        fill: packFill(t.fill),
        locks: t.locks.slice(0, NLOCK).map((l) => ({ ...l })),
      };
    }

    if (t.engineId >= ENGINE_NAMES.length) {
      // No debería ocurrir (cubierto por foreignEngine), por seguridad.
      const def = TRK_DEF[k] ?? { engine: 0, preset: 0 };
      return {
        engine: def.engine,
        preset: def.preset,
        fm6: [...FM6_INIT_PK],
        p: defaultParams(def.engine),
        step: t.step.slice(0, NSTEP).map(synthStepFrom),
        dstep: [],
        micro: [...t.micro],
        fill: packFill(t.fill),
        locks: t.locks.slice(0, NLOCK).map((l) => ({ ...l })),
      };
    }

    return {
      engine: t.engineId,
      preset: t.presetIndex,
      fm6: fm6Patch(t.engineId, t.params),
      p: [...t.params],
      step: t.step.slice(0, NSTEP).map(synthStepFrom),
      dstep: [],
      micro: [...t.micro],
      fill: packFill(t.fill),
      locks: t.locks.slice(0, NLOCK).map((l) => ({ ...l })),
    };
  });

  return { tracks, g, sel: project.sel, solo: 0 };
}

/** Proyecto de una sección ('A'..'D') si está presente en el archivo. */
export function sectionProject(
  parsed: ParsedSloopSong,
  scene: SectionScene,
): Fun6Project | null {
  return parsed.sections[scene] ?? null;
}

/** Estado del worklet para una escena del archivo, o `null` si no existe. */
export function buildSectionState(
  parsed: ParsedSloopSong,
  scene: SectionScene,
): WorkletState | null {
  const project = sectionProject(parsed, scene);
  return project ? buildWorkletState(project) : null;
}

const SONG_SECTION_GLOBALS = new Set<number>([G_DRLVL, G_DRREV, G_DRDLY]);

/**
 * Estado para una entrada del modo Canción: pistas y ajustes de la sección,
 * pero globales del loop base salvo G_DRLVL, G_DRREV y G_DRDLY (project.c
 * `proj_apply(&proj_slot[scene], 0)`).
 */
export function buildSongEntryState(
  parsed: ParsedSloopSong,
  scene: SectionScene,
): WorkletState | null {
  const section = buildSectionState(parsed, scene);
  if (!section) return null;
  const base = buildWorkletState(parsed.project);
  const g = section.g.map((v, i) => (SONG_SECTION_GLOBALS.has(i) ? v : (base.g[i] ?? v)));
  return { ...section, g };
}
