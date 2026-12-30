'use client';

import { memo, useEffect, useState } from 'react';
import { Icon } from './ui';
import { usePlayer } from '@/context/PlayerContext';
import type { SongSummary } from '@/lib/types';
import { formatTime, SECTION_COLORS, TRACK_COLORS } from '@/lib/format';
import {
  DRUM_LANES,
  STEP_DIVISIONS,
  drumKitName,
  enginePresetName,
} from '@/lib/sloop/constants';
import { renderWav, type RenderSelection } from '@/lib/sloop/render';
import { fetchSloopSong } from '@/lib/sloop/song-source';
import {
  SECTION_ORDER,
  activeProjectFor,
  initialTrackMute,
  loopBars,
  safeDuration,
  sectionBars,
  selectionLabel,
  selectionSuffix,
  type PlaybackStatus,
  type TrackMute,
} from '@/lib/sloop/playback';
import type { DecodedTrack, Fun6Project, ParsedSloopSong, SynthStep } from '@/lib/sloopsong';

const FALLBACK_TRACK_COLORS = ['var(--blue)', 'var(--green)', 'var(--yellow)', 'var(--orange)'];
const NO_POSITIONS: number[] = [-1, -1, -1, -1];
const NO_MUTE: TrackMute = [false, false, false, false];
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

export default function SloopPlayer({ song }: { song: SongSummary }) {
  const {
    current,
    status,
    time: elapsed,
    duration: totalDuration,
    volume,
    muted,
    parsed,
    loadState,
    loadError,
    engineError,
    selection,
    positions,
    currentEntry,
    trackMuted,
    soloMask,
    toggle,
    stop,
    playSong,
    setVolume,
    toggleMute,
    setSelection,
    toggleTrackMute,
    toggleTrackSolo,
  } = usePlayer();
  const [pageParsed, setPageParsed] = useState<ParsedSloopSong | null>(null);
  const [pageLoadState, setPageLoadState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [pageLoadError, setPageLoadError] = useState('');
  const [localSelection, setLocalSelection] = useState<RenderSelection>({ kind: 'loop' });
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState('');

  useEffect(() => {
    const ctrl = new AbortController();
    setPageLoadState('loading');
    setPageParsed(null);
    setPageLoadError('');
    setLocalSelection({ kind: 'loop' });
    fetchSloopSong(song.slug, ctrl.signal)
      .then((p) => {
        if (ctrl.signal.aborted) return;
        setPageParsed(p);
        setPageLoadState('ready');
      })
      .catch((err: unknown) => {
        if (ctrl.signal.aborted) return;
        setPageLoadError(err instanceof Error ? err.message : 'No se pudo cargar la canción.');
        setPageLoadState('error');
      });
    return () => ctrl.abort();
  }, [song.slug]);

  const isCurrent = current?.slug === song.slug;

  const effParsed = isCurrent ? parsed : pageParsed;
  const effLoadState = isCurrent ? loadState : pageLoadState;
  const effLoadError = isCurrent ? loadError : pageLoadError;
  const effSelection = isCurrent ? selection : localSelection;
  const effPositions = isCurrent ? positions : NO_POSITIONS;
  const effEntry = isCurrent ? currentEntry : 0;
  const effStatus: PlaybackStatus = isCurrent ? status : 'ready';
  const effElapsed = isCurrent ? elapsed : 0;
  const effTotalDuration = isCurrent
    ? totalDuration
    : effParsed
      ? safeDuration(effParsed, effSelection)
      : 0;
  const effTrackMuted = isCurrent
    ? trackMuted
    : effParsed
      ? initialTrackMute(effParsed.project)
      : NO_MUTE;
  const effSoloMask = isCurrent ? soloMask : 0;
  const effEngineError = isCurrent ? engineError : '';

  const chooseSelection = (nextSel: RenderSelection) => {
    if (isCurrent) setSelection(nextSel);
    else setLocalSelection(nextSel);
  };

  const handlePlay = () => {
    if (isCurrent) {
      toggle();
      return;
    }
    playSong(song, undefined, effSelection);
  };

  const handleExport = async () => {
    if (!effParsed || exporting) return;
    setExporting(true);
    setExportError('');
    try {
      await new Promise<void>((resolve) => {
        setTimeout(resolve, 0);
      });
      const bytes = await loadWasmBytes();
      const wav = await renderWav(effParsed, effSelection, bytes);
      const blob = new Blob([wav.slice()], { type: 'audio/wav' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${song.slug}-${selectionSuffix(effSelection)}.wav`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) {
      setExportError(err instanceof Error ? err.message : 'No se pudo exportar el WAV.');
    } finally {
      setExporting(false);
    }
  };

  if (effLoadState === 'error') {
    return (
      <div className="sloop-player" data-state="error">
        <p className="sloop-error" role="alert">
          <Icon name="warning" size={14} /> No se pudo reproducir esta canción:{' '}
          {effLoadError || 'formato no soportado'}.
        </p>
        <p className="sloop-notice">
          <Icon name="info" size={14} /> Puedes descargar el archivo original:{' '}
          <a href={`/api/songs/${song.slug}/download`}>descargar .sloopsong</a>.
        </p>
      </div>
    );
  }

  if (effLoadState === 'idle' || effLoadState === 'loading' || !effParsed) {
    return (
      <div className="sloop-player" data-state="loading" aria-busy="true">
        <p className="sloop-skeleton" role="status">
          Cargando canción…
        </p>
      </div>
    );
  }

  const rootState: string = effStatus === 'ready' ? 'ready' : effStatus;
  const activeProject = activeProjectFor(effParsed, effSelection, effEntry);
  const mixProject = activeProject ?? effParsed.project;
  const percent =
    effTotalDuration > 0 ? Math.min(100, Math.max(0, (effElapsed / effTotalDuration) * 100)) : 0;
  const playingNow = effStatus === 'playing';
  const statusText =
    effStatus === 'playing'
      ? 'Reproduciendo'
      : effStatus === 'paused'
        ? 'En pausa'
        : effStatus === 'stopped'
          ? 'Detenido'
          : effStatus === 'ended'
            ? 'Terminado'
            : effStatus === 'error'
              ? 'Error de audio'
              : 'Motor SLOOP 2.8.5 (WASM)';
  const sectionScenes = SECTION_ORDER.filter((scene) => effParsed.sections[scene] !== undefined);
  const songBars = effParsed.project.orderEntries.reduce((acc, e) => acc + e.bars, 0);
  const canExport = !exporting;
  const drumTrack = activeProject?.decodedTracks[3];

  return (
    <div className="sloop-player" data-state={rootState}>
      <div className="sloop-controls" role="group" aria-label="Reproductor SLOOP">
        <button
          type="button"
          className="playbtn playbtn--lg sloop-play"
          onClick={handlePlay}
          aria-label={playingNow ? `Pausar ${song.title}` : `Reproducir ${song.title}`}
          aria-pressed={playingNow}
        >
          <Icon name={playingNow ? 'pause_fill' : 'play_fill'} size={26} />
        </button>
        <div className="sloop-controls__main">
          <div className="sloop-controls__top">
            <span className="sloop-time">
              {formatTime(effElapsed)} / {formatTime(effTotalDuration)}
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
            aria-valuemax={Math.round(effTotalDuration * 100) / 100}
            aria-valuenow={Math.round(effElapsed * 100) / 100}
            aria-valuetext={`${formatTime(effElapsed)} de ${formatTime(effTotalDuration)}`}
          >
            <span className="sloop-progress__fill" style={{ width: `${percent}%` }} />
          </div>
        </div>
        <div className="sloop-controls__vol">
          <button
            type="button"
            className="icon-btn"
            onClick={toggleMute}
            aria-label={muted ? 'Activar sonido' : 'Silenciar'}
            aria-pressed={muted}
          >
            <Icon name={muted ? 'speaker_mute' : 'speaker_wave_2'} size={20} />
          </button>
          <input
            type="range"
            className="range range--volume sloop-volume"
            min={0}
            max={1}
            step={0.01}
            value={muted ? 0 : volume}
            onChange={(e) => setVolume(Number(e.target.value))}
            aria-label="Volumen"
          />
        </div>
        <div className="sloop-controls__actions">
          <button
            type="button"
            className="btn btn--outline sloop-btn-stop"
            onClick={stop}
            disabled={!isCurrent || effStatus === 'ready' || effStatus === 'error'}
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

      {effEngineError && (
        <p className="sloop-error" role="alert">
          <Icon name="warning" size={14} /> {effEngineError}
        </p>
      )}
      {exportError && (
        <p className="sloop-error" role="alert">
          <Icon name="warning" size={14} /> {exportError}
        </p>
      )}

      {effParsed.project.externalResources.length > 0 && (
        <div className="sloop-notice sloop-notice--warn" role="note">
          <Icon name="warning" size={14} />
          <div>
            <p className="sloop-notice__title">Recursos externos no incluidos en el archivo</p>
            <ul className="sloop-notice__list">
              {effParsed.project.externalResources.map((res, i) => (
                <li key={`${res.kind}-${i}`}>{res.detail}</li>
              ))}
            </ul>
          </div>
        </div>
      )}

      <div className="sloop-selections" role="group" aria-label="Selección de reproducción">
        <button
          type="button"
          className={`sloop-chip${effSelection.kind === 'loop' ? ' is-active' : ''}`}
          aria-pressed={effSelection.kind === 'loop'}
          onClick={() => chooseSelection({ kind: 'loop' })}
        >
          Loop ({barsText(loopBars(effParsed.project))})
        </button>
        {sectionScenes.map((scene) => {
          const activeChip = effSelection.kind === 'section' && effSelection.scene === scene;
          const idx = SECTION_ORDER.indexOf(scene);
          return (
            <button
              key={scene}
              type="button"
              className={`sloop-chip${activeChip ? ' is-active' : ''}`}
              style={{ ['--chip-color' as string]: SECTION_COLORS[idx] ?? 'var(--accent)' }}
              aria-pressed={activeChip}
              onClick={() => chooseSelection({ kind: 'section', scene })}
            >
              {scene} ({barsText(sectionBars(effParsed, scene))})
            </button>
          );
        })}
        {effParsed.project.sectionsPlayable && (
          <button
            type="button"
            className={`sloop-chip sloop-chip--song${effSelection.kind === 'song' ? ' is-active' : ''}`}
            aria-pressed={effSelection.kind === 'song'}
            onClick={() => chooseSelection({ kind: 'song' })}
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
            const soloOn = (effSoloMask & (1 << i)) !== 0;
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
                    className={`sloop-mix__btn${effTrackMuted[i] ? ' is-on' : ''}`}
                    aria-pressed={effTrackMuted[i]}
                    aria-label={`Mute pista ${i + 1} (${engineLabel})`}
                    disabled={!isCurrent}
                    onClick={() => toggleTrackMute(i)}
                  >
                    MUTE
                  </button>
                  <button
                    type="button"
                    className={`sloop-mix__btn sloop-mix__btn--solo${soloOn ? ' is-on' : ''}`}
                    aria-pressed={soloOn}
                    aria-label={`Solo pista ${i + 1} (${engineLabel})`}
                    disabled={!isCurrent}
                    onClick={() => toggleTrackSolo(i)}
                  >
                    SOLO
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {activeProject && (
        <section className="sloop-viz" aria-labelledby="sloop-viz-title">
          <h3 className="sloop-section-title" id="sloop-viz-title">
            VISUALIZACIÓN <span className="sloop-viz__sel">{selectionLabel(effSelection)}</span>
          </h3>
          {[0, 1, 2].map((i) => {
            const t = activeProject.decodedTracks[i];
            if (!t) return null;
            return (
              <PianoRoll
                key={i}
                trackIndex={i}
                track={t}
                position={effPositions[i] ?? -1}
                active={playingNow}
                color={trackColor(activeProject, i)}
              />
            );
          })}
          {drumTrack && activeProject && (
            <DrumGrid
              track={drumTrack}
              position={effPositions[3] ?? -1}
              active={playingNow}
              color={trackColor(activeProject, 3)}
            />
          )}
        </section>
      )}
    </div>
  );
}
