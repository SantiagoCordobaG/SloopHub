'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { usePlayer } from '@/context/PlayerContext';
import { formatTime } from '@/lib/format';
import { Icon } from './ui';

export default function PlayerBar() {
  const {
    current,
    playing,
    time,
    duration,
    volume,
    muted,
    toggle,
    next,
    prev,
    setVolume,
    toggleMute,
  } = usePlayer();
  const router = useRouter();
  const pathname = usePathname();

  if (!current) return null;
  const dur = duration || current.durationSec || 0;
  const pct = dur > 0 ? Math.min(100, Math.max(0, (time / dur) * 100)) : 0;
  const songHref = `/song/${current.slug}`;
  if (pathname === songHref) return null;

  return (
    <>
      <section className="player" aria-label="Reproductor">
        <div className="player__track">
          <Link href={songHref} className="player__cover" aria-label={`Abrir ficha de ${current.title}`}>
            <img src={current.coverUrl ?? ''} alt={`Portada de ${current.title}`} />
          </Link>
          <div className="player__meta">
            <Link href={songHref} className="player__title" title={current.title}>
              {current.title}
            </Link>
            <Link href={`/u/${current.creator.username}`} className="player__creator">
              {current.creator.displayName}
            </Link>
          </div>
          <Link href={songHref} className="player__open" aria-label="Abrir ficha">
            <Icon name="caret_up" size={16} />
          </Link>
        </div>
        <div className="player__center">
          <div className="player__controls">
            <button type="button" className="icon-btn" onClick={prev} aria-label="Canción anterior">
              <Icon name="caret_left" size={18} />
            </button>
            <button
              type="button"
              className="player__play"
              onClick={toggle}
              aria-label={playing ? 'Pausar' : 'Reproducir'}
            >
              <Icon name={playing ? 'pause_fill' : 'play_fill'} size={20} />
            </button>
            <button type="button" className="icon-btn" onClick={next} aria-label="Siguiente canción">
              <Icon name="caret_right" size={18} />
            </button>
          </div>
          <div className="player__progress">
            <span className="player__time">{formatTime(time)}</span>
            <div
              className="sloop-progress"
              style={{ flex: 1 }}
              role="progressbar"
              aria-label="Progreso de reproducción"
              aria-valuemin={0}
              aria-valuemax={Math.round(dur * 100) / 100}
              aria-valuenow={Math.round(time * 100) / 100}
              aria-valuetext={`${formatTime(time)} de ${formatTime(dur)}`}
            >
              <span className="sloop-progress__fill" style={{ width: `${pct}%` }} />
            </div>
            <span className="player__time">{formatTime(dur)}</span>
          </div>
        </div>
        <div className="player__right">
          <button
            type="button"
            className="icon-btn"
            onClick={toggleMute}
            aria-label={muted ? 'Activar sonido' : 'Silenciar'}
            aria-pressed={muted}
          >
            <Icon
              name={muted ? 'speaker_mute' : volume > 0.6 ? 'speaker_wave_3' : volume > 0.2 ? 'speaker_wave_2' : 'speaker_wave_1'}
              size={20}
            />
          </button>
          <input
            type="range"
            className="range range--volume"
            min={0}
            max={1}
            step={0.01}
            value={muted ? 0 : volume}
            onChange={(e) => setVolume(Number(e.target.value))}
            aria-label="Volumen"
          />
        </div>
      </section>

      <section className="miniplayer" aria-label="Mini-reproductor">
        <div className="miniplayer__body">
          <button
            type="button"
            className="miniplayer__open"
            onClick={() => router.push(songHref)}
            aria-label={`Abrir ficha de ${current.title}`}
          >
            <img className="miniplayer__cover" src={current.coverUrl ?? ''} alt={`Portada de ${current.title}`} />
            <span className="miniplayer__meta">
              <span className="miniplayer__title">{current.title}</span>
              <span className="miniplayer__creator">{current.creator.displayName}</span>
            </span>
          </button>
          <button
            type="button"
            className="miniplayer__play"
            onClick={toggle}
            aria-label={playing ? 'Pausar' : 'Reproducir'}
          >
            <Icon name={playing ? 'pause_fill' : 'play_fill'} size={22} />
          </button>
        </div>
        <div className="miniplayer__progress" aria-hidden="true">
          <span style={{ width: `${pct}%` }} />
        </div>
      </section>
    </>
  );
}
