'use client';

import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import SongPlayer from './SongPlayer';
import { Icon } from './ui';
import type { SongSummary } from '@/lib/types';
import { formatTime, SECTION_COLORS, TRACK_COLORS } from '@/lib/format';
import {
  DRUM_LANES,
  STEP_DIVISIONS,
  drumKitName,
  enginePresetName,
} from '@/lib/sloop/constants';
import {
  buildSectionState,
  buildSongEntryState,
  buildWorkletState,
  type WorkletState,
} from '@/lib/sloop/snapshot';
import { fetchSloopSong } from '@/lib/sloop/song-source';
import { SloopEngine } from '@/lib/sloop/engine';
import { renderWav, selectionDurationSec, type RenderSelection } from '@/lib/sloop/render';
import type {
  DecodedTrack,
  Fun6Project,
  ParsedSloopSong,
  SectionScene,
  SynthStep,
} from '@/lib/sloopsong';

type PlaybackStatus = 'ready' | 'playing' | 'paused' | 'stopped' | 'ended' | 'error';

const SECTION_ORDER: readonly SectionScene[] = ['A', 'B', 'C', 'D'];
const FALLBACK_TRACK_COLORS = ['var(--blue)', 'var(--green)', 'var(--yellow)', 'var(--orange)'];
const NOTE_LETTERS = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const ROW_H = 10;
const FOUR: readonly number[] = [0, 1, 2, 3];

/* ------------------------------------------------------------------ */
/* Caché del WASM para exportar                                        */
/* ------------------------------------------------------------------ */

let wasmBytesPromise: Promise<Uint8Array> | null = null;

function loadWasmBytes(): Promise<Uint8Array> {
  if (!wasmBytesPromise) {
    wasmBytesPromise = fetch('/sloop/sloop-preview.wasm')
      .then((res) => {
        if (!res.ok) throw new Error(`No se pudo descargar el motor SLOOP (HTTP ${res.status}).`);
        return res.arrayBuffer();
      })
      .then((buf) => new Uint8Array(buf))
      .catch((err: unknown) => {
        wasmBytesPromise = null;
        throw err;
      });
  }
  return wasmBytesPromise;
}

/* ------------------------------------------------------------------ */
/* Helpers puros                                                       */
/* ------------------------------------------------------------------ */

function noteName(midi: number): string {
  const idx = ((midi % 12) + 12) % 12;
  const oct = Math.floor(midi / 12) - 1;
  return `${NOTE_LETTERS[idx]}${oct}`;
}

function formatBars(bars: number): string {
  if (!Number.isFinite(bars)) return '0';
  return Number.isInteger(bars) ? String(bars) : String(Math.round(bars * 100) / 100);
}

function barsText(bars: number): string {
  return `${formatBars(bars)} ${bars === 1 ? 'compás' : 'compases'}`;
}

function trackColor(project: Fun6Project, index: number): string {
  const name = project.tracks[index]?.color ?? '';
  return TRACK_COLORS[name] ?? FALLBACK_TRACK_COLORS[index] ?? 'var(--accent)';
}

function barSec(project: Fun6Project): number {
  return (4 * 60) / project.bpm;
}

function applyMix(state: WorkletState, muted: readonly boolean[], solo: number): WorkletState {
  return {
    ...state,
    solo: solo & 0x0f,
    tracks: state.tracks.map((t, i) => ({
      ...t,
      p: t.p.map((v, pi) => (pi === 40 ? (muted[i] ? 1 : 0) : v)),
    })),
  };
}

function stateForSelection(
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

function safeDuration(parsed: ParsedSloopSong, sel: RenderSelection): number {
  try {
    return selectionDurationSec(parsed, sel);
  } catch {
    return parsed.project.loopDurationSec;
  }
}

function localElapsed(parsed: ParsedSloopSong, sel: RenderSelection, raw: number): number {
  const total = safeDuration(parsed, sel);
  if (total <= 0) return 0;
  if (sel.kind === 'song') {
    if (parsed.project.orderLoop) return ((raw % total) + total) % total;
    return Math.min(Math.max(0, raw), total);
  }
  return ((raw % total) + total) % total;
}

function activeProjectFor(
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

function loopBars(project: Fun6Project): number {
  let bars = 0;
  for (const t of project.decodedTracks) {
    const spb = t.stepsPerBar > 0 ? t.stepsPerBar : 16;
    bars = Math.max(bars, t.length / spb);
  }
  return bars;
}

function sectionBars(parsed: ParsedSloopSong, scene: SectionScene): number {
  const entry = parsed.project.orderEntries.find((e) => e.sceneName === scene);
  if (entry) return entry.bars;
  const sec = parsed.sections[scene];
  return sec ? loopBars(sec) : 0;
}

function selectionSuffix(sel: RenderSelection): string {
  if (sel.kind === 'section') return `scene-${sel.scene.toLowerCase()}`;
  return sel.kind;
}

function selectionLabel(sel: RenderSelection): string {
  if (sel.kind === 'loop') return 'Loop';
  if (sel.kind === 'section') return `Sección ${sel.scene}`;
  return 'Canción';
}

function describeSynthStep(
  step: SynthStep,
  micro: number,
  fill: number,
  hasLock: boolean,
): string {
  const notes: string[] = [];
  const parts: string[] = [];
  if (step.time === 1) {
    parts.push('TIE');
  } else if (step.time === 2 || step.n === 0) {
    parts.push('silencio');
  } else {
    for (let k = 0; k < step.n && k < 4; k++) notes.push(noteName(step.notes[k] ?? 0));
  }
  if (notes.length > 0) parts.unshift(notes.join(' + '));
  if (step.flags & 1) parts.push('acento');
  if (step.flags & 2) parts.push('slide');
  if (fill) parts.push(`fill ${fill}`);
  if (micro !== 0) parts.push(`micro ${micro}`);
  if (hasLock) parts.push('lock');
  return parts.join(', ');
}

function rollRange(steps: SynthStep[]): { lo: number; hi: number } {
  let min = Infinity;
  let max = -Infinity;
  for (const s of steps) {
    if (s.time !== 0 || s.n <= 0) continue;
    for (let k = 0; k < s.n && k < 4; k++) {
      const note = s.notes[k] ?? 0;
      if (note < min) min = note;
      if (note > max) max = note;
    }
  }
  if (!Number.isFinite(min) || !Number.isFinite(max)) {
    min = 60;
    max = 71;
  }
  if (max - min < 11) {
    const mid = (min + max) / 2;
    let lo = Math.max(0, Math.round(mid - 5.5));
    if (lo + 11 < max) lo = max - 11;
    min = lo;
    max = lo + 11;
  }
  return { lo: min, hi: max };
}

/* ------------------------------------------------------------------ */
/* Piano roll                                                          */
/* ------------------------------------------------------------------ */

interface PianoRollProps {
  trackIndex: number;
  track: DecodedTrack;
  position: number;
  active: boolean;
  color: string;
}

const PianoRoll = memo(function PianoRoll({
  trackIndex,
  track,
  position,
  active,
  color,
}: PianoRollProps) {
  const length = Math.max(1, Math.min(64, track.length));
  const steps = track.step.slice(0, length);
  const { lo, hi } = rollRange(steps);
  const rows = hi - lo + 1;
  const lockSteps = new Set<number>();
  for (const l of track.locks) lockSteps.add(l.step);
  const divLabel = STEP_DIVISIONS[track.div]?.label ?? track.divName;
  const presetLabel = enginePresetName(track.engineId, track.presetIndex) || 'Sonido del proyecto';

  return (
    <div className="sloop-track" style={{ ['--track-color' as string]: color }}>
      <header className="sloop-track__head">
        <span className="sloop-track__num" aria-hidden="true">
          {trackIndex + 1}
        </span>
        <span className="sloop-track__name">{track.engineName}</span>
        <span className="sloop-track__preset" title={presetLabel}>
          {presetLabel}
        </span>
        <span className="sloop-track__meta">
          LEN {length} · DIV {divLabel}
        </span>
      </header>
      <div className="sloop-roll__scroll">
        <div className="sloop-roll">
          <div className="sloop-roll__labels" style={{ height: `${rows * ROW_H}px` }} aria-hidden="true">
            {Array.from({ length: rows }, (_, idx) => {
              const note = hi - idx;
              const show = note % 12 === 0 || note === lo || note === hi;
              if (!show) return null;
              return (
                <span
                  key={note}
                  className="sloop-roll__label"
                  style={{ top: `${idx * ROW_H}px` }}
                >
                  {noteName(note)}
                </span>
              );
            })}
          </div>
          <div
            className="sloop-roll__cols"
            role="group"
            aria-label={`Piano roll de ${track.engineName}: ${length} pasos`}
            style={{ height: `${rows * ROW_H}px` }}
          >
            {steps.map((step, si) => {
              const micro = track.micro[si] ?? 0;
              const fill = track.fill[si] ?? 0;
              const hasLock = lockSteps.has(si);
              const isCurrent = active && position === si;
              const label = `Paso ${si + 1}: ${describeSynthStep(step, micro, fill, hasLock)}`;
              const colClass = [
                'sloop-roll__col',
                isCurrent ? 'is-playing' : '',
                fill === 1 ? 'is-fill' : '',
                fill === 2 ? 'is-fill2' : '',
              ]
                .filter(Boolean)
                .join(' ');
              const notes: number[] = [];
              if (step.time === 0 && step.n > 0) {
                for (let k = 0; k < step.n && k < 4; k++) {
                  const n = step.notes[k] ?? 0;
                  if (n >= lo && n <= hi) notes.push(n);
                }
              }
              const accent = (step.flags & 1) !== 0;
              const slide = (step.flags & 2) !== 0;
              return (
                <div key={si} className={colClass} role="img" aria-label={label}>
                  {notes.map((note, k) => (
                    <span
                      key={`${note}-${k}`}
                      className={`sloop-roll__note${accent ? ' is-accent' : ''}${slide ? ' is-slide' : ''}`}
                      style={{
                        bottom: `${(note - lo) * ROW_H}px`,
                        height: `${ROW_H - 2}px`,
                      }}
                    />
                  ))}
                  {step.time === 1 && <span className="sloop-roll__tie" />}
                  {micro !== 0 && <span className="sloop-roll__micro" />}
                  {hasLock && <span className="sloop-roll__lock" />}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
});

/* ------------------------------------------------------------------ */
/* Rejilla de batería                                                  */
/* ------------------------------------------------------------------ */

interface DrumGridProps {
  track: DecodedTrack;
  position: number;
  active: boolean;
  color: string;
}

const DrumGrid = memo(function DrumGrid({ track, position, active, color }: DrumGridProps) {
  const length = Math.max(1, Math.min(64, track.length));
  const kitName = drumKitName(track.params[63] ?? 0) || '—';
  const lanes = DRUM_LANES.slice(0, 16);
  const divLabel = STEP_DIVISIONS[track.div]?.label ?? track.divName;

  return (
    <div className="sloop-track sloop-track--drums" style={{ ['--track-color' as string]: color }}>
      <header className="sloop-track__head">
        <span className="sloop-track__num" aria-hidden="true">
          4
        </span>
        <span className="sloop-track__name">DRUMS</span>
        <span className="sloop-track__preset" title={kitName}>
          {kitName}
        </span>
        <span className="sloop-track__meta">
          LEN {length} · DIV {divLabel}
        </span>
      </header>
      <div className="sloop-drums__scroll">
        <div
          className="sloop-drums__grid"
          role="group"
          aria-label={`Rejilla de batería: ${lanes.length} filas × ${length} pasos`}
          style={{ ['--sloop-steps' as string]: String(length) }}
        >
          <div className="sloop-drums__row sloop-drums__row--head" aria-hidden="true">
            <span className="sloop-drums__label">PASO</span>
            {Array.from({ length }, (_, si) => (
              <span
                key={si}
                className={`sloop-drums__num${active && position === si ? ' is-playing' : ''}`}
              >
                {si + 1}
              </span>
            ))}
          </div>
          {lanes.map((lane, laneIdx) => {
            const activeSteps: number[] = [];
            for (let si = 0; si < length; si++) {
              if (track.dstep[si]?.on[laneIdx]) activeSteps.push(si + 1);
            }
            return (
              <div
                className="sloop-drums__row"
                key={laneIdx}
                role="img"
                aria-label={`${lane.name}: ${activeSteps.length > 0 ? `pasos ${activeSteps.join(', ')}` : 'ninguno'}`}
              >
                <span className="sloop-drums__label" title={lane.name}>
                  {lane.name}
                </span>
                {Array.from({ length }, (_, si) => {
                  const step = track.dstep[si];
                  const on = step?.on[laneIdx] ?? false;
                  const lvl = Math.max(0, Math.min(3, step?.lvl[laneIdx] ?? 0));
                  const rat = step?.rat[laneIdx] ?? 0;
                  const cls = [
                    'sloop-drums__cell',
                    on ? `is-on sloop-drums__cell--lvl${lvl}` : '',
                    rat > 0 ? 'is-rat' : '',
                    active && position === si ? 'is-playing' : '',
                  ]
                    .filter(Boolean)
                    .join(' ');
                  return <span key={si} className={cls} />;
                })}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
});

/* ------------------------------------------------------------------ */
/* Reproductor                                                         */
/* ------------------------------------------------------------------ */

export default function SloopPlayer({ song, queue }: { song: SongSummary; queue: SongSummary[] }) {
  const [phase, setPhase] = useState<'loading' | 'ready' | 'error'>('loading');
  const [loadError, setLoadError] = useState('');
  const [parsed, setParsed] = useState<ParsedSloopSong | null>(null);
  const [mounted, setMounted] = useState(false);
  const [selection, setSelection] = useState<RenderSelection>({ kind: 'loop' });
  const [status, setStatus] = useState<PlaybackStatus>('ready');
  const [engineError, setEngineError] = useState('');
  const [elapsed, setElapsed] = useState(0);
  const [positions, setPositions] = useState<number[]>([-1, -1, -1, -1]);
  const [trackMuted, setTrackMuted] = useState<[boolean, boolean, boolean, boolean]>([
    false,
    false,
    false,
    false,
  ]);
  const [soloMask, setSoloMask] = useState(0);
  const [currentEntry, setCurrentEntry] = useState(0);
  const [volume, setVolume] = useState(0.8);
  const [volMuted, setVolMuted] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState('');

  const engineRef = useRef<SloopEngine | null>(null);
  const parsedRef = useRef<ParsedSloopSong | null>(null);
  const selectionRef = useRef<RenderSelection>({ kind: 'loop' });
  const statusRef = useRef<PlaybackStatus>('ready');
  const startAtRef = useRef(0);
  const entryRef = useRef(0);
  const elapsedRef = useRef(0);
  const trackMutedRef = useRef<[boolean, boolean, boolean, boolean]>([
    false,
    false,
    false,
    false,
  ]);
  const soloMaskRef = useRef(0);
  const volMutedRef = useRef(false);
  const mountedRef = useRef(true);

  const setPlayback = useCallback((next: PlaybackStatus) => {
    statusRef.current = next;
    setStatus(next);
  }, []);

  const updateElapsed = useCallback((next: number) => {
    elapsedRef.current = next;
    setElapsed(next);
  }, []);

  const getEngine = useCallback((): SloopEngine => {
    const existing = engineRef.current;
    if (existing && existing.state !== 'closed') return existing;
    const eng = new SloopEngine();
    eng.onTransport = (pos) => {
      if (mountedRef.current) setPositions(pos);
    };
    eng.onError = (err) => {
      eng.panic();
      eng.play(false);
      if (!mountedRef.current) return;
      setEngineError(err.message);
      statusRef.current = 'error';
      setStatus('error');
    };
    engineRef.current = eng;
    return eng;
  }, []);

  useEffect(() => {
    setMounted(true);
    return () => {
      mountedRef.current = false;
      const eng = engineRef.current;
      engineRef.current = null;
      if (eng) void eng.close();
    };
  }, []);

  useEffect(() => {
    const ctrl = new AbortController();
    let alive = true;
    const prevEngine = engineRef.current;
    if (prevEngine) {
      engineRef.current = null;
      void prevEngine.close();
    }
    setPhase('loading');
    setParsed(null);
    parsedRef.current = null;
    setEngineError('');
    setExportError('');
    setPlayback('ready');
    updateElapsed(0);
    setPositions([-1, -1, -1, -1]);
    setCurrentEntry(0);
    entryRef.current = 0;
    setLoadError('');
    fetchSloopSong(song.slug, ctrl.signal)
      .then((p) => {
        if (!alive) return;
        setParsed(p);
        parsedRef.current = p;
        const muted: [boolean, boolean, boolean, boolean] = [false, false, false, false];
        for (let i = 0; i < 4; i++) {
          muted[i] = (p.project.decodedTracks[i]?.params[40] ?? 0) !== 0;
        }
        trackMutedRef.current = muted;
        setTrackMuted(muted);
        soloMaskRef.current = 0;
        setSoloMask(0);
        selectionRef.current = { kind: 'loop' };
        setSelection({ kind: 'loop' });
        entryRef.current = 0;
        setCurrentEntry(0);
        updateElapsed(0);
        setPositions([-1, -1, -1, -1]);
        setPlayback('ready');
        setPhase('ready');
      })
      .catch((err: unknown) => {
        if (!alive || ctrl.signal.aborted) return;
        const msg = err instanceof Error ? err.message : 'No se pudo cargar la canción.';
        setLoadError(msg);
        setPhase('error');
      });
    return () => {
      alive = false;
      ctrl.abort();
    };
  }, [song.slug, setPlayback, updateElapsed]);

  // Bucle de tiempo y cambio de sección en modo Canción.
  useEffect(() => {
    if (status !== 'playing' || !parsed) return;
    let raf = 0;
    const tick = () => {
      const eng = engineRef.current;
      const p = parsedRef.current;
      const sel = selectionRef.current;
      const now = eng?.contextTime;
      if (!eng || !p || now == null) {
        raf = requestAnimationFrame(tick);
        return;
      }
      const raw0 = Math.max(0, now - startAtRef.current);
      if (sel.kind === 'song') {
        const total = safeDuration(p, sel);
        let raw = raw0;
        if (total > 0 && raw >= total) {
          if (p.project.orderLoop) {
            const wraps = Math.floor(raw / total);
            raw -= wraps * total;
            startAtRef.current += wraps * total;
          } else {
            eng.panic();
            eng.play(false);
            updateElapsed(total);
            setPositions([-1, -1, -1, -1]);
            setPlayback('ended');
            return;
          }
        }
        const bar = barSec(p.project);
        const entries = p.project.orderEntries;
        let idx = 0;
        let acc = 0;
        for (let i = 0; i < entries.length; i++) {
          const entry = entries[i];
          if (!entry) break;
          const d = entry.bars * bar;
          if (raw >= acc + d && i < entries.length - 1) {
            acc += d;
            idx = i + 1;
          } else {
            idx = i;
            break;
          }
        }
        if (idx !== entryRef.current) {
          entryRef.current = idx;
          setCurrentEntry(idx);
          const st = stateForSelection(p, sel, idx, trackMutedRef.current, soloMaskRef.current);
          // En el límite de sección el firmware reinicia cada pista al paso 0.
          if (st) eng.restart(st);
        }
        const prev = elapsedRef.current;
        if (Math.abs(raw - prev) >= 0.04 || raw < prev) updateElapsed(raw);
      } else {
        const total = safeDuration(p, sel);
        const local = total > 0 ? raw0 % total : 0;
        const prev = elapsedRef.current;
        if (Math.abs(local - prev) >= 0.04 || local < prev) updateElapsed(local);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [status, parsed, setPlayback, updateElapsed]);

  const handlePlayPause = async () => {
    const p = parsedRef.current;
    if (!p || phase !== 'ready') return;
    setEngineError('');
    try {
      if (statusRef.current === 'playing') {
        const eng = engineRef.current;
        if (eng) {
          const now = eng.contextTime;
          if (now != null) {
            const local = localElapsed(p, selectionRef.current, Math.max(0, now - startAtRef.current));
            updateElapsed(local);
          }
          await eng.pause();
        }
        setPlayback('paused');
        return;
      }
      if (statusRef.current === 'paused') {
        const eng = getEngine();
        await eng.resume();
        const now = eng.contextTime ?? 0;
        startAtRef.current = now - elapsedRef.current;
        setPlayback('playing');
        return;
      }
      const eng = getEngine();
      if (eng.state === 'idle') {
        await eng.start();
      } else if (eng.state === 'paused') {
        await eng.resume();
      }
      eng.setVolume(volMutedRef.current ? 0 : volume);
      entryRef.current = 0;
      setCurrentEntry(0);
      const state = stateForSelection(
        p,
        selectionRef.current,
        0,
        trackMutedRef.current,
        soloMaskRef.current,
      );
      if (state) eng.restart(state);
      startAtRef.current = eng.contextTime ?? 0;
      updateElapsed(0);
      setPositions([-1, -1, -1, -1]);
      setPlayback('playing');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'No se pudo iniciar la reproducción.';
      setEngineError(msg);
      setPlayback('error');
    }
  };

  const handleStop = () => {
    const eng = engineRef.current;
    if (eng) {
      eng.panic();
      eng.play(false);
    }
    entryRef.current = 0;
    setCurrentEntry(0);
    updateElapsed(0);
    setPositions([-1, -1, -1, -1]);
    setPlayback('stopped');
  };

  const changeSelection = (next: RenderSelection) => {
    const p = parsedRef.current;
    if (!p) return;
    const eng = engineRef.current;
    const current = statusRef.current;
    const active = current === 'playing';
    const paused = current === 'paused';
    selectionRef.current = next;
    setSelection(next);
    entryRef.current = 0;
    setCurrentEntry(0);
    setPositions([-1, -1, -1, -1]);
    updateElapsed(0);
    const state = stateForSelection(p, next, 0, trackMutedRef.current, soloMaskRef.current);
    if (eng && eng.state !== 'idle' && eng.state !== 'closed' && state) {
      if (active) {
        eng.restart(state);
        startAtRef.current = eng.contextTime ?? 0;
      } else if (paused) {
        eng.sync(state);
      } else {
        eng.sync(state);
        if (current === 'ended') setPlayback('stopped');
      }
    } else if (current !== 'ready') {
      setPlayback('ready');
    }
  };

  const applyLiveMix = (muted: readonly boolean[], solo: number) => {
    const p = parsedRef.current;
    const eng = engineRef.current;
    if (!p || !eng || eng.state === 'idle' || eng.state === 'closed') return;
    const st = stateForSelection(p, selectionRef.current, entryRef.current, muted, solo);
    if (st) eng.sync(st);
  };

  const toggleMute = (index: number) => {
    const prev = trackMutedRef.current;
    const next: [boolean, boolean, boolean, boolean] = [prev[0], prev[1], prev[2], prev[3]];
    next[index] = !prev[index];
    trackMutedRef.current = next;
    setTrackMuted(next);
    applyLiveMix(next, soloMaskRef.current);
  };

  const toggleSolo = (index: number) => {
    const next = soloMaskRef.current ^ (1 << index);
    soloMaskRef.current = next;
    setSoloMask(next);
    applyLiveMix(trackMutedRef.current, next);
  };

  const handleVolume = (value: number) => {
    setVolume(value);
    engineRef.current?.setVolume(volMutedRef.current ? 0 : value);
  };

  const toggleVolMute = () => {
    const next = !volMutedRef.current;
    volMutedRef.current = next;
    setVolMuted(next);
    engineRef.current?.setVolume(next ? 0 : volume);
  };

  const handleExport = async () => {
    const p = parsedRef.current;
    if (!p || exporting) return;
    setExporting(true);
    setExportError('');
    try {
      await new Promise<void>((resolve) => {
        setTimeout(resolve, 0);
      });
      const bytes = await loadWasmBytes();
      const sel = selectionRef.current;
      const wav = await renderWav(p, sel, bytes);
      if (!mountedRef.current) return;
      const blob = new Blob([wav.slice()], { type: 'audio/wav' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${song.slug}-${selectionSuffix(sel)}.wav`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) {
      if (mountedRef.current) {
        setExportError(err instanceof Error ? err.message : 'No se pudo exportar el WAV.');
      }
    } finally {
      if (mountedRef.current) setExporting(false);
    }
  };

  const totalDuration = useMemo(
    () => (parsed ? safeDuration(parsed, selection) : 0),
    [parsed, selection],
  );

  if (phase === 'loading') {
    return (
      <div className="sloop-player" data-state="loading" aria-busy="true">
        <p className="sloop-skeleton" role="status">
          Cargando canción…
        </p>
      </div>
    );
  }

  if (phase === 'error' || !parsed) {
    return (
      <div className="sloop-player" data-state="error">
        {song.hasAudio ? (
          <>
            <SongPlayer song={song} queue={queue} />
            <p className="sloop-notice" role="status">
              <Icon name="info" size={14} /> No se pudo abrir el archivo nativo (
              {loadError || 'formato no soportado'}); se muestra la vista previa de audio.
            </p>
          </>
        ) : (
          <p className="sloop-error" role="alert">
            <Icon name="warning" size={14} /> No se pudo reproducir esta canción:{' '}
            {loadError || 'formato no soportado'}. Puedes descargar el archivo .sloopsong.
          </p>
        )}
      </div>
    );
  }

  const rootState: string = status === 'ready' ? 'ready' : status;
  const activeProject = activeProjectFor(parsed, selection, currentEntry);
  const mixProject = activeProject ?? parsed.project;
  const percent = totalDuration > 0 ? Math.min(100, Math.max(0, (elapsed / totalDuration) * 100)) : 0;
  const statusText =
    status === 'playing'
      ? 'Reproduciendo'
      : status === 'paused'
        ? 'En pausa'
        : status === 'stopped'
          ? 'Detenido'
          : status === 'ended'
            ? 'Terminado'
            : status === 'error'
              ? 'Error de audio'
              : 'Motor SLOOP 2.8.5 (WASM)';
  const sectionScenes = SECTION_ORDER.filter((scene) => parsed.sections[scene] !== undefined);
  const songBars = parsed.project.orderEntries.reduce((acc, e) => acc + e.bars, 0);
  const canExport = !exporting;
  const drumTrack = activeProject?.decodedTracks[3];

  return (
    <div className="sloop-player" data-state={rootState}>
      <div className="sloop-controls" role="group" aria-label="Reproductor SLOOP">
        <button
          type="button"
          className="playbtn playbtn--lg sloop-play"
          onClick={() => {
            void handlePlayPause();
          }}
          aria-label={status === 'playing' ? `Pausar ${song.title}` : `Reproducir ${song.title}`}
          aria-pressed={status === 'playing'}
        >
          <Icon name={status === 'playing' ? 'pause_fill' : 'play_fill'} size={26} />
        </button>
        <div className="sloop-controls__main">
          <div className="sloop-controls__top">
            <span className="sloop-time">
              {formatTime(elapsed)} / {formatTime(totalDuration)}
            </span>
            <span className="sloop-state" aria-live="polite">
              {statusText}
            </span>
          </div>
          <div
            className="sloop-progress"
            role="progressbar"
            aria-label="Progreso de reproducción"
            aria-valuemin={0}
            aria-valuemax={Math.round(totalDuration * 100) / 100}
            aria-valuenow={Math.round(elapsed * 100) / 100}
            aria-valuetext={`${formatTime(elapsed)} de ${formatTime(totalDuration)}`}
          >
            <span className="sloop-progress__fill" style={{ width: `${percent}%` }} />
          </div>
        </div>
        <div className="sloop-controls__vol">
          <button
            type="button"
            className="icon-btn"
            onClick={toggleVolMute}
            aria-label={volMuted ? 'Activar sonido' : 'Silenciar'}
            aria-pressed={volMuted}
          >
            <Icon name={volMuted ? 'speaker_mute' : 'speaker_wave_2'} size={20} />
          </button>
          <input
            type="range"
            className="range range--volume sloop-volume"
            min={0}
            max={1}
            step={0.01}
            value={volMuted ? 0 : volume}
            onChange={(e) => handleVolume(Number(e.target.value))}
            aria-label="Volumen"
          />
        </div>
        <div className="sloop-controls__actions">
          <button
            type="button"
            className="btn btn--outline sloop-btn-stop"
            onClick={handleStop}
            disabled={status === 'ready' || status === 'error'}
            aria-label="Detener"
          >
            <span className="sloop-stop-icon" aria-hidden="true" /> STOP
          </button>
          <button
            type="button"
            className="btn btn--accent-outline sloop-btn-export"
            onClick={() => {
              void handleExport();
            }}
            disabled={!canExport}
            aria-busy={exporting}
          >
            {exporting ? 'Renderizando…' : 'Exportar WAV'}
          </button>
        </div>
      </div>

      <p className="sloop-engine-note">Audio del motor SLOOP 2.8.5 (WASM) — sin FM-1 física.</p>

      {engineError && (
        <p className="sloop-error" role="alert">
          <Icon name="warning" size={14} /> {engineError}
        </p>
      )}
      {exportError && (
        <p className="sloop-error" role="alert">
          <Icon name="warning" size={14} /> {exportError}
        </p>
      )}

      {parsed.project.externalResources.length > 0 && (
        <div className="sloop-notice sloop-notice--warn" role="note">
          <Icon name="warning" size={14} />
          <div>
            <p className="sloop-notice__title">Recursos externos no incluidos en el archivo</p>
            <ul className="sloop-notice__list">
              {parsed.project.externalResources.map((res, i) => (
                <li key={`${res.kind}-${i}`}>{res.detail}</li>
              ))}
            </ul>
          </div>
        </div>
      )}

      <div className="sloop-selections" role="group" aria-label="Selección de reproducción">
        <button
          type="button"
          className={`sloop-chip${selection.kind === 'loop' ? ' is-active' : ''}`}
          aria-pressed={selection.kind === 'loop'}
          onClick={() => changeSelection({ kind: 'loop' })}
        >
          Loop ({barsText(loopBars(parsed.project))})
        </button>
        {sectionScenes.map((scene) => {
          const activeChip = selection.kind === 'section' && selection.scene === scene;
          const idx = SECTION_ORDER.indexOf(scene);
          return (
            <button
              key={scene}
              type="button"
              className={`sloop-chip${activeChip ? ' is-active' : ''}`}
              style={{ ['--chip-color' as string]: SECTION_COLORS[idx] ?? 'var(--accent)' }}
              aria-pressed={activeChip}
              onClick={() => changeSelection({ kind: 'section', scene })}
            >
              {scene} ({barsText(sectionBars(parsed, scene))})
            </button>
          );
        })}
        {parsed.project.sectionsPlayable && (
          <button
            type="button"
            className={`sloop-chip sloop-chip--song${selection.kind === 'song' ? ' is-active' : ''}`}
            aria-pressed={selection.kind === 'song'}
            onClick={() => changeSelection({ kind: 'song' })}
          >
            Canción ({barsText(songBars)})
          </button>
        )}
      </div>

      <section className="sloop-mixer" aria-labelledby="sloop-mixer-title">
        <h3 className="sloop-section-title" id="sloop-mixer-title">
          MEZCLADOR
        </h3>
        <div className="sloop-mixer__rows">
          {FOUR.map((i) => {
            const t = mixProject.decodedTracks[i];
            if (!t) return null;
            const color = trackColor(mixProject, i);
            const isDrums = i === 3;
            const engineLabel = isDrums ? 'DRUMS' : t.engineName;
            const presetLabel = isDrums
              ? drumKitName(t.params[63] ?? 0) || '—'
              : enginePresetName(t.engineId, t.presetIndex) || 'Sonido del proyecto';
            const soloOn = (soloMask & (1 << i)) !== 0;
            return (
              <div
                key={i}
                className="sloop-mix"
                style={{ ['--track-color' as string]: color }}
              >
                <span className="sloop-mix__num" aria-hidden="true">
                  {i + 1}
                </span>
                <div className="sloop-mix__info">
                  <span className="sloop-mix__name">{engineLabel}</span>
                  <span className="sloop-mix__preset" title={presetLabel}>
                    {presetLabel}
                  </span>
                  <span className="sloop-mix__meta">
                    NIV {t.params[0] ?? 0} · PAN {t.params[39] ?? 0}
                  </span>
                </div>
                <div className="sloop-mix__btns">
                  <button
                    type="button"
                    className={`sloop-mix__btn${trackMuted[i] ? ' is-on' : ''}`}
                    aria-pressed={trackMuted[i]}
                    aria-label={`Mute pista ${i + 1} (${engineLabel})`}
                    onClick={() => toggleMute(i)}
                  >
                    MUTE
                  </button>
                  <button
                    type="button"
                    className={`sloop-mix__btn sloop-mix__btn--solo${soloOn ? ' is-on' : ''}`}
                    aria-pressed={soloOn}
                    aria-label={`Solo pista ${i + 1} (${engineLabel})`}
                    onClick={() => toggleSolo(i)}
                  >
                    SOLO
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {mounted && activeProject && (
        <section className="sloop-viz" aria-labelledby="sloop-viz-title">
          <h3 className="sloop-section-title" id="sloop-viz-title">
            VISUALIZACIÓN <span className="sloop-viz__sel">{selectionLabel(selection)}</span>
          </h3>
          {[0, 1, 2].map((i) => {
            const t = activeProject.decodedTracks[i];
            if (!t) return null;
            return (
              <PianoRoll
                key={i}
                trackIndex={i}
                track={t}
                position={positions[i] ?? -1}
                active={status === 'playing'}
                color={trackColor(activeProject, i)}
              />
            );
          })}
          {drumTrack && activeProject && (
            <DrumGrid
              track={drumTrack}
              position={positions[3] ?? -1}
              active={status === 'playing'}
              color={trackColor(activeProject, 3)}
            />
          )}
        </section>
      )}
    </div>
  );
}
