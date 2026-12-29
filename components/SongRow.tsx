'use client';

import Link from 'next/link';
import type { SongSummary } from '@/lib/types';
import { usePlayer } from '@/context/PlayerContext';
import { formatCount } from '@/lib/format';
import { HeartIcon, Icon } from './ui';

interface SongRowProps {
  song: SongSummary;
  queue?: SongSummary[];
}

export default function SongRow({ song, queue }: SongRowProps) {
  const { current, playing, playSong } = usePlayer();
  const isCurrent = current?.id === song.id;
  const isPlaying = isCurrent && playing;
  return (
    <article className={`srow ${isCurrent ? 'is-current' : ''}`}>
      <Link
        href={`/song/${song.slug}`}
        className="srow__cover"
        tabIndex={-1}
        aria-label={`Abrir ficha de ${song.title}`}
      >
        <img src={song.coverUrl ?? ''} alt={`Portada de ${song.title}`} loading="lazy" />
      </Link>
      <div className="srow__main">
        <Link href={`/song/${song.slug}`} className="srow__title">
          {song.title}
        </Link>
        <p className="srow__sub">
          <Link href={`/u/${song.creator.username}`}>{song.creator.displayName}</Link>
          <span aria-hidden="true"> · </span>
          {song.genre}
        </p>
      </div>
      <span className="srow__col">{song.bpm} BPM</span>
      <span className="likebtn likebtn--static" aria-label={`${formatCount(song.likes)} me gusta`}>
        <HeartIcon size={15} />
        <span>{formatCount(song.likes)}</span>
      </span>
      <button
        type="button"
        className={`playbtn playbtn--sm ${isCurrent ? 'is-current' : ''}`}
        onClick={() => playSong(song, queue)}
        aria-label={isPlaying ? `Pausar ${song.title}` : `Reproducir ${song.title}`}
        aria-pressed={isPlaying}
      >
        <Icon name={isPlaying ? 'pause_fill' : 'play_fill'} size={18} />
      </button>
    </article>
  );
}
