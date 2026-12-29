'use client';

import Link from 'next/link';
import type { SongSummary } from '@/lib/types';
import { usePlayer } from '@/context/PlayerContext';
import { formatCount, formatTime, genreColor } from '@/lib/format';
import { HeartIcon } from './ui';
import { PlayButton } from './SongCard';

export default function Hero({ song, queue }: { song: SongSummary; queue: SongSummary[] }) {
  const { current, playing, time, duration } = usePlayer();
  const isCurrent = current?.id === song.id;
  const dur = isCurrent && duration ? duration : song.durationSec;
  const pct = isCurrent && dur > 0 ? Math.min(100, (time / dur) * 100) : 0;

  return (
    <section className="hero" aria-labelledby="hero-title">
      <div className="hero__media">
        <img className="hero__img" src={song.coverUrl ?? ''} alt={`Portada de ${song.title}`} />
        <div className="hero__gradient" aria-hidden="true" />
        <span className="hero__badge">{formatTime(song.durationSec)}</span>
        <span className="hero__genre" style={{ borderColor: genreColor(song.genre) }}>
          {song.genre}
        </span>
        <span className="hero__kicker">DESTACADO</span>
      </div>
      <div className="hero__body">
        <div className="hero__info">
          <h2 className="hero__title" id="hero-title">
            <Link href={`/song/${song.slug}`}>{song.title}</Link>
          </h2>
          <p className="hero__creator">
            por <Link href={`/u/${song.creator.username}`}>{song.creator.displayName}</Link>
            <span aria-hidden="true"> · </span>
            {song.bpm} BPM
          </p>
        </div>
        <div className="hero__actions">
          <span className="hero__like hero__like--static" aria-label={`${formatCount(song.likes)} me gusta`}>
            <HeartIcon size={22} />
            <span>{formatCount(song.likes)}</span>
          </span>
          <PlayButton song={song} queue={queue} size="lg" />
        </div>
        {isCurrent && (
          <div className="hero__progress" aria-hidden="true">
            <span style={{ width: `${pct}%` }} />
          </div>
        )}
        {isCurrent && <span className="sr-only">{playing ? 'Sonando ahora' : 'En pausa'}</span>}
      </div>
    </section>
  );
}
