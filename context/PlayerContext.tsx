'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type { SongSummary } from '@/lib/types';
import { SloopEngine } from '@/lib/sloop/engine';
import { fetchSloopSong } from '@/lib/sloop/song-source';
import type { RenderSelection } from '@/lib/sloop/render';
import type { ParsedSloopSong } from '@/lib/sloopsong';
import {
  barSec,
  initialTrackMute,
  localElapsed,
  safeDuration,
  stateForSelection,
  type PlaybackStatus,
  type TrackMute,
} from '@/lib/sloop/playback';

export type LoadState = 'idle' | 'loading' | 'ready' | 'error';

export interface PlayerContextValue {
  current: SongSummary | null;
  queue: SongSummary[];
  playing: boolean;
  status: PlaybackStatus;
  time: number;
  duration: number;
  volume: number;
  muted: boolean;
  parsed: ParsedSloopSong | null;
  loadState: LoadState;
  loadError: string;
  engineError: string;
  selection: RenderSelection;
  positions: number[];
  currentEntry: number;
  trackMuted: TrackMute;
  soloMask: number;
  playSong: (
    song: SongSummary,
    queue?: SongSummary[],
    initialSelection?: RenderSelection,
  ) => void;
  toggle: () => void;
  stop: () => void;
  next: () => void;
  prev: () => void;
  setVolume: (v: number) => void;
  toggleMute: () => void;
  setSelection: (sel: RenderSelection) => void;
  toggleTrackMute: (index: number) => void;
  toggleTrackSolo: (index: number) => void;
}

const PlayerContext = createContext<PlayerContextValue | null>(null);

const NO_POSITIONS: number[] = [-1, -1, -1, -1];

function readVolume(): number {
  try {
    const raw = window.localStorage.getItem('sloophub:volume');
    const n = raw === null ? 0.8 : Number(raw);
    return Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : 0.8;
  } catch {
    return 0.8;
  }
}

function readMuted(): boolean {
  try {
    return window.localStorage.getItem('sloophub:muted') === '1';
  } catch {
    return false;
  }
}

export function PlayerProvider({ children }: { children: ReactNode }) {
  const [current, setCurrent] = useState<SongSummary | null>(null);
  const [queue, setQueue] = useState<SongSummary[]>([]);
  const [status, setStatus] = useState<PlaybackStatus>('ready');
  const [time, setTime] = useState(0);
  const [volume, setVolumeState] = useState<number>(readVolume);
  const [muted, setMuted] = useState<boolean>(readMuted);
  const [parsed, setParsed] = useState<ParsedSloopSong | null>(null);
  const [loadState, setLoadState] = useState<LoadState>('idle');
  const [loadError, setLoadError] = useState('');
  const [engineError, setEngineError] = useState('');
  const [selection, setSelectionState] = useState<RenderSelection>({ kind: 'loop' });
  const [positions, setPositions] = useState<number[]>(NO_POSITIONS);
  const [currentEntry, setCurrentEntry] = useState(0);
  const [trackMuted, setTrackMuted] = useState<TrackMute>([false, false, false, false]);
  const [soloMask, setSoloMask] = useState(0);

  const engineRef = useRef<SloopEngine | null>(null);
  const mountedRef = useRef(true);
  const currentRef = useRef<SongSummary | null>(null);
  const queueRef = useRef<SongSummary[]>([]);
  const indexRef = useRef(0);
  const parsedRef = useRef<ParsedSloopSong | null>(null);
  const loadStateRef = useRef<LoadState>('idle');
  const selectionRef = useRef<RenderSelection>({ kind: 'loop' });
  const statusRef = useRef<PlaybackStatus>('ready');
  const startAtRef = useRef(0);
  const entryRef = useRef(0);
  const elapsedRef = useRef(0);
  const trackMutedRef = useRef<TrackMute>([false, false, false, false]);
  const soloMaskRef = useRef(0);
  const volumeRef = useRef(volume);
  const mutedRef = useRef(muted);
  const loadTokenRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    try {
      window.localStorage.setItem('sloophub:volume', String(volume));
      window.localStorage.setItem('sloophub:muted', muted ? '1' : '0');
    } catch {
      /* almacenamiento no disponible */
    }
  }, [volume, muted]);

  const setPlayback = useCallback((next: PlaybackStatus) => {
    statusRef.current = next;
    setStatus(next);
  }, []);

  const updateElapsed = useCallback((next: number) => {
    elapsedRef.current = next;
    setTime(next);
  }, []);

  const setLoad = useCallback((next: LoadState) => {
    loadStateRef.current = next;
    setLoadState(next);
  }, []);

  const getEngine = useCallback((): SloopEngine => {
    const existing = engineRef.current;
    if (existing && existing.state !== 'closed') return existing;
    const eng = new SloopEngine();
    eng.volume = mutedRef.current ? 0 : volumeRef.current;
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
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      abortRef.current?.abort();
      const eng = engineRef.current;
      engineRef.current = null;
      if (eng) void eng.close();
    };
  }, []);

  const loadSong = useCallback(
    async (
      song: SongSummary,
      autoplay: boolean,
      prime?: Promise<unknown>,
      initialSelection: RenderSelection = { kind: 'loop' },
    ): Promise<void> => {
      const token = ++loadTokenRef.current;
      abortRef.current?.abort();
      const ctrl = new AbortController();
      abortRef.current = ctrl;

      const eng = engineRef.current;
      if (eng) {
        eng.panic();
        eng.play(false);
      }

      parsedRef.current = null;
      setParsed(null);
      setEngineError('');
      setLoad('loading');
      setLoadError('');
      setPlayback('ready');
      updateElapsed(0);
      setPositions(NO_POSITIONS);
      entryRef.current = 0;
      setCurrentEntry(0);
      selectionRef.current = initialSelection;
      setSelectionState(initialSelection);
      soloMaskRef.current = 0;
      setSoloMask(0);

      try {
        const p = await fetchSloopSong(song.slug, ctrl.signal);
        if (!mountedRef.current || token !== loadTokenRef.current) return;

        const muted = initialTrackMute(p.project);
        trackMutedRef.current = muted;
        setTrackMuted(muted);
        parsedRef.current = p;
        setParsed(p);
        updateElapsed(0);
        setPositions(NO_POSITIONS);
        entryRef.current = 0;
        setCurrentEntry(0);
        setPlayback('ready');
        setLoad('ready');

        if (autoplay) {
          if (prime) {
            const primeError = await prime;
            if (primeError) {
              if (!mountedRef.current || token !== loadTokenRef.current) return;
              const msg =
                primeError instanceof Error
                  ? primeError.message
                  : 'No se pudo iniciar la reproducción.';
              setEngineError(msg);
              setPlayback('error');
              return;
            }
          }
          if (!mountedRef.current || token !== loadTokenRef.current) return;
          const e = engineRef.current;
          if (!e) return;
          try {
            if (e.state === 'idle') await e.start();
            else if (e.state === 'paused') await e.resume();
            e.setVolume(mutedRef.current ? 0 : volumeRef.current);
            const state = stateForSelection(
              p,
              selectionRef.current,
              0,
              trackMutedRef.current,
              soloMaskRef.current,
            );
            if (state) e.restart(state);
            startAtRef.current = e.contextTime ?? 0;
            updateElapsed(0);
            setPositions(NO_POSITIONS);
            setPlayback('playing');
          } catch (err) {
            if (!mountedRef.current || token !== loadTokenRef.current) return;
            const msg =
              err instanceof Error ? err.message : 'No se pudo iniciar la reproducción.';
            setEngineError(msg);
            setPlayback('error');
          }
        }
      } catch (err) {
        if (!mountedRef.current || ctrl.signal.aborted || token !== loadTokenRef.current) return;
        const msg = err instanceof Error ? err.message : 'No se pudo cargar la canción.';
        setLoadError(msg);
        setLoad('error');
        setPlayback('ready');
      }
    },
    [setLoad, setPlayback, updateElapsed],
  );

  const startCurrentFromZero = useCallback(async (): Promise<void> => {
    const p = parsedRef.current;
    if (!p || loadStateRef.current !== 'ready') return;
    setEngineError('');
    try {
      const eng = getEngine();
      if (eng.state === 'idle') await eng.start();
      else if (eng.state === 'paused') await eng.resume();
      eng.setVolume(mutedRef.current ? 0 : volumeRef.current);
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
      setPositions(NO_POSITIONS);
      setPlayback('playing');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'No se pudo iniciar la reproducción.';
      setEngineError(msg);
      setPlayback('error');
    }
  }, [getEngine, setPlayback, updateElapsed]);

  const toggle = useCallback(() => {
    const p = parsedRef.current;
    if (!p || loadStateRef.current !== 'ready') return;
    if (statusRef.current === 'playing') {
      const eng = engineRef.current;
      void (async () => {
        if (eng) {
          const now = eng.contextTime;
          if (now != null) {
            const local = localElapsed(
              p,
              selectionRef.current,
              Math.max(0, now - startAtRef.current),
            );
            updateElapsed(local);
          }
          await eng.pause();
        }
        setPlayback('paused');
      })();
      return;
    }
    if (statusRef.current === 'paused') {
      const eng = getEngine();
      void (async () => {
        try {
          await eng.resume();
          const now = eng.contextTime ?? 0;
          startAtRef.current = now - elapsedRef.current;
          setPlayback('playing');
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'No se pudo reanudar la reproducción.';
          setEngineError(msg);
          setPlayback('error');
        }
      })();
      return;
    }
    void startCurrentFromZero();
  }, [getEngine, setPlayback, startCurrentFromZero, updateElapsed]);

  const stop = useCallback(() => {
    const eng = engineRef.current;
    if (eng) {
      eng.panic();
      eng.play(false);
    }
    entryRef.current = 0;
    setCurrentEntry(0);
    updateElapsed(0);
    setPositions(NO_POSITIONS);
    setPlayback('stopped');
  }, [setPlayback, updateElapsed]);

  const playSong = useCallback(
    (song: SongSummary, nextQueue?: SongSummary[], initialSelection?: RenderSelection) => {
      const base = nextQueue && nextQueue.length > 0 ? nextQueue : [song];
      const list = [...base];
      if (!list.some((s) => s.id === song.id)) list.unshift(song);
      queueRef.current = list;
      indexRef.current = Math.max(0, list.findIndex((s) => s.id === song.id));
      setQueue(list);

      if (currentRef.current?.slug === song.slug) {
        toggle();
        return;
      }

      currentRef.current = song;
      setCurrent(song);
      setEngineError('');

      // Crear/reanudar el AudioContext dentro del gesto del usuario, antes de la red.
      const eng = getEngine();
      eng.setVolume(mutedRef.current ? 0 : volumeRef.current);
      const prime: Promise<unknown> = (async () => {
        try {
          if (eng.state === 'idle') await eng.start();
          else if (eng.state === 'paused') await eng.resume();
          return null;
        } catch (err) {
          return err instanceof Error ? err : new Error('No se pudo iniciar la reproducción.');
        }
      })();

      void loadSong(song, true, prime, initialSelection);
    },
    [getEngine, loadSong, toggle],
  );

  const next = useCallback(() => {
    const q = queueRef.current;
    if (q.length === 0) return;
    if (q.length === 1) {
      void startCurrentFromZero();
      return;
    }
    const idx = (indexRef.current + 1) % q.length;
    indexRef.current = idx;
    const target = q[idx];
    if (target) playSong(target, q);
  }, [playSong, startCurrentFromZero]);

  const prev = useCallback(() => {
    const q = queueRef.current;
    if (q.length === 0) return;
    if (q.length === 1) {
      void startCurrentFromZero();
      return;
    }
    const idx = (indexRef.current - 1 + q.length) % q.length;
    indexRef.current = idx;
    const target = q[idx];
    if (target) playSong(target, q);
  }, [playSong, startCurrentFromZero]);

  const setVolume = useCallback((v: number) => {
    const clamped = Math.min(1, Math.max(0, Number.isFinite(v) ? v : 0));
    volumeRef.current = clamped;
    setVolumeState(clamped);
    engineRef.current?.setVolume(mutedRef.current ? 0 : clamped);
  }, []);

  const toggleMute = useCallback(() => {
    const next = !mutedRef.current;
    mutedRef.current = next;
    setMuted(next);
    engineRef.current?.setVolume(next ? 0 : volumeRef.current);
  }, []);

  const applyLiveMix = useCallback((muted: readonly boolean[], solo: number) => {
    const p = parsedRef.current;
    const eng = engineRef.current;
    if (!p || !eng || eng.state === 'idle' || eng.state === 'closed') return;
    const st = stateForSelection(p, selectionRef.current, entryRef.current, muted, solo);
    if (st) eng.sync(st);
  }, []);

  const setSelection = useCallback(
    (nextSel: RenderSelection) => {
      const p = parsedRef.current;
      if (!p) return;
      const eng = engineRef.current;
      const currentStatus = statusRef.current;
      const active = currentStatus === 'playing';
      const paused = currentStatus === 'paused';
      selectionRef.current = nextSel;
      setSelectionState(nextSel);
      entryRef.current = 0;
      setCurrentEntry(0);
      setPositions(NO_POSITIONS);
      updateElapsed(0);
      const state = stateForSelection(
        p,
        nextSel,
        0,
        trackMutedRef.current,
        soloMaskRef.current,
      );
      if (eng && eng.state !== 'idle' && eng.state !== 'closed' && state) {
        if (active) {
          eng.restart(state);
          startAtRef.current = eng.contextTime ?? 0;
        } else if (paused) {
          eng.sync(state);
        } else {
          eng.sync(state);
          if (currentStatus === 'ended') setPlayback('stopped');
        }
      } else if (currentStatus !== 'ready') {
        setPlayback('ready');
      }
    },
    [setPlayback, updateElapsed],
  );

  const toggleTrackMute = useCallback(
    (index: number) => {
      if (index < 0 || index > 3) return;
      const prevMuted = trackMutedRef.current;
      const nextMuted: TrackMute = [prevMuted[0], prevMuted[1], prevMuted[2], prevMuted[3]];
      nextMuted[index] = !prevMuted[index];
      trackMutedRef.current = nextMuted;
      setTrackMuted(nextMuted);
      applyLiveMix(nextMuted, soloMaskRef.current);
    },
    [applyLiveMix],
  );

  const toggleTrackSolo = useCallback(
    (index: number) => {
      if (index < 0 || index > 3) return;
      const nextMask = soloMaskRef.current ^ (1 << index);
      soloMaskRef.current = nextMask;
      setSoloMask(nextMask);
      applyLiveMix(trackMutedRef.current, nextMask);
    },
    [applyLiveMix],
  );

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
            setPositions(NO_POSITIONS);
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
        const prevElapsed = elapsedRef.current;
        if (Math.abs(raw - prevElapsed) >= 0.04 || raw < prevElapsed) updateElapsed(raw);
      } else {
        const total = safeDuration(p, sel);
        const local = total > 0 ? raw0 % total : 0;
        const prevElapsed = elapsedRef.current;
        if (Math.abs(local - prevElapsed) >= 0.04 || local < prevElapsed) updateElapsed(local);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [status, parsed, setPlayback, updateElapsed]);

  /* Atajo Espacio: play/pausa, ignorando campos editables, controles y modales */
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.code !== 'Space' && event.key !== ' ') return;
      if (event.defaultPrevented || event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.closest('input, textarea, select, button, a, [contenteditable="true"], [role="button"], [role="dialog"]') ||
          target.isContentEditable)
      ) {
        return;
      }
      if (document.querySelector('[role="dialog"][aria-modal="true"]')) return;
      if (!currentRef.current) return;
      event.preventDefault();
      toggle();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [toggle]);

  const duration = useMemo(() => {
    if (parsed) return safeDuration(parsed, selection);
    return current?.durationSec ?? 0;
  }, [parsed, selection, current]);

  const value = useMemo<PlayerContextValue>(
    () => ({
      current,
      queue,
      playing: status === 'playing',
      status,
      time,
      duration,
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
      playSong,
      toggle,
      stop,
      next,
      prev,
      setVolume,
      toggleMute,
      setSelection,
      toggleTrackMute,
      toggleTrackSolo,
    }),
    [
      current,
      queue,
      status,
      time,
      duration,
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
      playSong,
      toggle,
      stop,
      next,
      prev,
      setVolume,
      toggleMute,
      setSelection,
      toggleTrackMute,
      toggleTrackSolo,
    ],
  );

  return <PlayerContext.Provider value={value}>{children}</PlayerContext.Provider>;
}

export function usePlayer(): PlayerContextValue {
  const ctx = useContext(PlayerContext);
  if (!ctx) throw new Error('usePlayer debe usarse dentro de PlayerProvider');
  return ctx;
}
