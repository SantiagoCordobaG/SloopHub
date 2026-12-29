'use client';

import Link from 'next/link';
import type { SongSummary } from '@/lib/types';
import { usePlayer } from '@/context/PlayerContext';
import { formatCount, genreColor } from '@/lib/format';
import { HeartIcon, Icon } from './ui';

interface SongCardProps {
  song: SongSummary;
  queue?: SongSummary[];
  compact?: boolean;
}

export function PlayButton({
  song,
  queue,
  size = 'sm',
}: {
  song: SongSummary;
  queue?: SongSummary[];
  size?: 'sm' | 'lg';
}) {
  const { current, playing, playSong } = usePlayer();
  const isCurrent = current?.id === song.id;
  const isPlaying = isCurrent && playing;
  return (
    <button
      type="button"
      className={`playbtn playbtn--${size} ${isCurrent ? 'is-current' : ''}`}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        playSong(song, queue);
      }}
      aria-label={isPlaying ? `Pausar ${song.title}` : `Reproducir ${song.title}`}
      aria-pressed={isPlaying}
    >
      <Icon name={isPlaying ? 'pause_fill' : 'play_fill'} size={size === 'lg' ? 26 : 18} />
    </button>
  );
}

export default function SongCard({ song, queue, compact = false }: SongCardProps) {
  const { current, playing } = usePlayer();
  const isCurrent = current?.id === song.id;
  const isPlaying = isCurrent && playing;
  const href = `/song/${song.slug}`;

  if (compact) {
    return (
      <article className={`hcard ${isCurrent ? 'is-current' : ''}`}>
        <Link href={href} className="hcard__cover" aria-label={`${song.title}, de ${song.creator.displayName}`}>
          <img src={song.coverUrl ?? ''} alt={`Portada de ${song.title}`} loading="lazy" />
          {isPlaying && (
            <span className="playing-tag" aria-label="Sonando">
              <Icon name="speaker_wave_2" size={14} />
            </span>
          )}
        </Link>
        <Link href={href} className="hcard__title">
          {song.title}
        </Link>
        <Link href={`/u/${song.creator.username}`} className="hcard__creator">
          {song.creator.displayName}
        </Link>
      </article>
    );
  }

  return (
    <article className={`card ${isCurrent ? 'is-current' : ''}`}>
      <div className="card__cover">
        <Link href={href} className="card__cover-link" tabIndex={-1} aria-label={`Abrir ficha de ${song.title}`}>
          <img src={song.coverUrl ?? ''} alt={`Portada de ${song.title}`} loading="lazy" />
        </Link>
        <span className="card__genre-bar" style={{ background: genreColor(song.genre) }} aria-hidden="true" />
        {isPlaying && (
          <span className="playing-tag" aria-label="Sonando">
            <Icon name="speaker_wave_2" size={14} />
            <span>SONANDO</span>
          </span>
        )}
        <PlayButton song={song} queue={queue} />
      </div>
      <h3 className="card__title">
        <Link href={href}>{song.title}</Link>
      </h3>
      <p className="card__sub">
        <Link href={`/u/${song.creator.username}`}>{song.creator.displayName}</Link>
        <span aria-hidden="true"> · </span>
        {song.genre}
      </p>
      <div className="card__meta">
        <span className="likebtn likebtn--static" aria-label={`${formatCount(song.likes)} me gusta`}>
          <HeartIcon size={15} />
          <span>{formatCount(song.likes)}</span>
        </span>
        <span className="card__dot" aria-hidden="true">
          ·
        </span>
        <span>{song.bpm} BPM</span>
      </div>
    </article>
  );
}
