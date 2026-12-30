/**
 * Tablas del formato SLOOP 2.8.5 extraídas del firmware/editor oficial
 * (`lib/sloop/tables.json`, GPL-3.0-only). Datos puros, sin dependencias.
 */
import tables from './tables.json';

export interface ParamDesc {
  label: string;
  fmt: number;
  min: number;
  max: number;
  def: number;
  unit: string;
  names: string[];
}

export interface EngineDesc {
  index: number;
  name: string;
  edit: ParamDesc[];
  presets: string[];
  titles?: string[];
}

export interface DrumKitTable {
  names: string[];
  def: number;
  min: number;
  max: number;
}

export interface DrumLane {
  note: number;
  name: string;
}

export interface Fm6Table {
  init: number[];
  factory: number[][];
}

interface Tables {
  engines: EngineDesc[];
  gDefaults: number[];
  globals: ParamDesc[];
  trackParams: ParamDesc[];
  drumKits: DrumKitTable;
  drumLanes: DrumLane[];
  fm6: Fm6Table;
}

const DATA = tables as unknown as Tables;

/** 12 motores del firmware 2.8.5 (SLICE no se compila). */
export const ENGINE_NAMES: readonly string[] = DATA.engines.map((e) => e.name);

export const ENGINES_TABLE: readonly EngineDesc[] = DATA.engines;

/** Nombre de fábrica del preset o '' si el índice no existe (no se inventa). */
export function enginePresetName(engineId: number, presetIndex: number): string {
  const engine = DATA.engines[engineId];
  if (!engine || !Number.isInteger(presetIndex) || presetIndex < 0) return '';
  return engine.presets[presetIndex] ?? '';
}

/** Valor por defecto del editor de un motor (P_E0..P_E7). */
export function engineEditDefault(engineId: number, slot: number): number {
  const engine = DATA.engines[engineId];
  return engine?.edit[slot]?.def ?? 0;
}

/** Nombre del kit de batería o '' si el índice no existe. */
export function drumKitName(index: number): string {
  return DATA.drumKits.names[index] ?? '';
}

export const DRUM_KIT_NAMES: readonly string[] = DATA.drumKits.names;

export const DRUM_LANES: readonly DrumLane[] = DATA.drumLanes;

/** Valores por defecto de los 50 globales (GP). */
export const G_DEFAULTS: readonly number[] = DATA.gDefaults;

export const FM6_INIT_PK: readonly number[] = DATA.fm6.init;

export const FM6_FACTORY_PK: readonly (readonly number[])[] = DATA.fm6.factory;

/** 63 parámetros de pista (P_LEVEL..P_POL). */
export const TRACK_PARAMS: readonly ParamDesc[] = DATA.trackParams;

/** 50 globales del dispositivo (G_BPM..G_FXFADE). */
export const GLOBALS: readonly ParamDesc[] = DATA.globals;

export interface StepDivision {
  label: string;
  /** Pasos por compás de 4/4. */
  stepsPerBar: number;
}

const DIV_STEPS_PER_BAR: readonly number[] = [4, 8, 16, 32, 12, 24, 2, 1, 0.5];
const DIV_LABELS: readonly string[] =
  DATA.trackParams[30]?.names ?? ['1/4', '1/8', '1/16', '1/32', '8T', '16T', '1/2', '1BAR', '2BAR'];

/** Divisiones de pista (P_DIV 0..8): etiqueta y pasos por compás. */
export const STEP_DIVISIONS: readonly StepDivision[] = DIV_LABELS.map((label, i) => ({
  label,
  stepsPerBar: DIV_STEPS_PER_BAR[i] ?? 16,
}));

/** Globales de batería que la sección conserva al cambiar de escena (project.c: all=0). */
export const G_DRLVL = 25;
export const G_DRREV = 26;

/** Global G_DRDLY (índice 32 dentro de los 50 globales; en FUN6 va en byte propio). */
export const G_DRDLY = 32;

/** Motor FM6 (índice 9). */
export const FM6_ENGINE = 9;

/** Global G_TXSRC (textura): 7..10 = samples de usuario USR1..USR4. */
export const G_TXSRC = 37;
