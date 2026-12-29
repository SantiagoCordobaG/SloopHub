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
import { useToast } from './ToastContext';

interface PlayerContextValue {
  current: SongSummary | null;
  queue: SongSummary[];
  playing: boolean;
  time: number;
  duration: number;
  volume: number;
  muted: boolean;
  playSong: (song: SongSummary, queue?: SongSummary[]) => void;
  toggle: () => void;
  next: () => void;
  prev: () => void;
  seek: (sec: number) => void;
  setVolume: (v: number) => void;
  toggleMute: () => void;
}

const PlayerContext = createContext<PlayerContextValue | null>(null);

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
  const { toast } = useToast();
  const audioRef = useRef<HTMLAudioElement>(null);
  const [current, setCurrent] = useState<SongSummary | null>(null);
  const [queue, setQueue] = useState<SongSummary[]>([]);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolumeState] = useState<number>(readVolume);
  const [muted, setMuted] = useState<boolean>(readMuted);

  const currentRef = useRef<SongSummary | null>(null);
  const queueRef = useRef<SongSummary[]>([]);
  const indexRef = useRef(0);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.volume = volume;
    audio.muted = muted;
    try {
      window.localStorage.setItem('sloophub:volume', String(volume));
      window.localStorage.setItem('sloophub:muted', muted ? '1' : '0');
    } catch {
      /* almacenamiento no disponible */
    }
  }, [volume, muted]);

  const startSong = useCallback(
    (song: SongSummary) => {
      const audio = audioRef.current;
      if (!audio) return;
      if (!song.audioUrl) {
        toast('Esta canción no tiene vista previa de audio.', 'error');
        return;
      }
      currentRef.current = song;
      setCurrent(song);
      setTime(0);
      setDuration(song.durationSec);
      audio.src = song.audioUrl;
      const promise = audio.play();
      if (promise) {
        promise
          .then(() => setPlaying(true))
          .catch(() => {
            setPlaying(false);
            toast('No se pudo reproducir la vista previa de audio.', 'error');
          });
      }
    },
    [toast],
  );

  const toggle = useCallback(() => {
    const audio = audioRef.current;
    if (!audio || !currentRef.current) return;
    if (audio.paused) {
      const promise = audio.play();
      if (promise) {
        promise
          .then(() => setPlaying(true))
          .catch(() => {
            setPlaying(false);
            toast('No se pudo reproducir la vista previa de audio.', 'error');
          });
      }
    } else {
      audio.pause();
      setPlaying(false);
    }
  }, [toast]);

  const playSong = useCallback(
    (song: SongSummary, nextQueue?: SongSummary[]) => {
      if (!song.hasAudio || !song.audioUrl) {
        toast('Esta canción no tiene vista previa de audio.', 'error');
        return;
      }
      if (currentRef.current?.id === song.id) {
        toggle();
        return;
      }
      const base = nextQueue && nextQueue.length > 0 ? nextQueue : [song];
      const list = base.filter((s) => s.hasAudio && s.audioUrl);
      if (!list.some((s) => s.id === song.id)) list.unshift(song);
      queueRef.current = list;
      indexRef.current = Math.max(0, list.findIndex((s) => s.id === song.id));
      setQueue(list);
      startSong(song);
    },
    [startSong, toggle, toast],
  );

  const next = useCallback(() => {
    const audio = audioRef.current;
    const q = queueRef.current;
    if (!audio || q.length === 0) return;
    if (q.length === 1) {
      audio.currentTime = 0;
      const promise = audio.play();
      if (promise) {
        promise
          .then(() => setPlaying(true))
          .catch(() => {
            setPlaying(false);
            toast('No se pudo reproducir la vista previa de audio.', 'error');
          });
      }
      return;
    }
    const idx = (indexRef.current + 1) % q.length;
    indexRef.current = idx;
    startSong(q[idx]!);
  }, [startSong, toast]);

  const prev = useCallback(() => {
    const audio = audioRef.current;
    const q = queueRef.current;
    if (!audio || q.length === 0) return;
    if (audio.currentTime > 3) {
      audio.currentTime = 0;
      setTime(0);
      return;
    }
    if (q.length === 1) {
      audio.currentTime = 0;
      setTime(0);
      return;
    }
    const idx = (indexRef.current - 1 + q.length) % q.length;
    indexRef.current = idx;
    startSong(q[idx]!);
  }, [startSong]);

  const seek = useCallback(
    (sec: number) => {
      const audio = audioRef.current;
      if (!audio) return;
      const max = Number.isFinite(audio.duration) ? audio.duration : duration;
      const clamped = Math.min(Math.max(sec, 0), max || 0);
      audio.currentTime = clamped;
      setTime(clamped);
    },
    [duration],
  );

  const setVolume = useCallback((v: number) => {
    setVolumeState(Math.min(1, Math.max(0, v)));
  }, []);

  const toggleMute = useCallback(() => setMuted((m) => !m), []);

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

  const value = useMemo<PlayerContextValue>(
    () => ({
      current,
      queue,
      playing,
      time,
      duration: duration || current?.durationSec || 0,
      volume,
      muted,
      playSong,
      toggle,
      next,
      prev,
      seek,
      setVolume,
      toggleMute,
    }),
    [current, queue, playing, time, duration, volume, muted, playSong, toggle, next, prev, seek, setVolume, toggleMute],
  );

  return (
    <PlayerContext.Provider value={value}>
      {children}
      <audio
        ref={audioRef}
        preload="metadata"
        onTimeUpdate={(e) => setTime(e.currentTarget.currentTime)}
        onDurationChange={(e) => {
          const d = e.currentTarget.duration;
          if (Number.isFinite(d) && d > 0) setDuration(d);
        }}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => {
          const q = queueRef.current;
          if (q.length <= 1) {
            setPlaying(false);
            setTime(0);
            if (audioRef.current) audioRef.current.currentTime = 0;
            return;
          }
          next();
        }}
      />
    </PlayerContext.Provider>
  );
}

export function usePlayer(): PlayerContextValue {
  const ctx = useContext(PlayerContext);
  if (!ctx) throw new Error('usePlayer debe usarse dentro de PlayerProvider');
  return ctx;
}
