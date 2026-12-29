import { Link } from 'react-router-dom';
import type { SongSummary } from '../api';
import { usePlayer } from '../context/PlayerContext';
import { formatCount } from '../format';
import { useLike } from '../hooks/useLike';
import { HeartIcon, Icon } from './ui';

interface SongRowProps {
  song: SongSummary;
  queue?: SongSummary[];
  onRemove?: (song: SongSummary) => void;
  removeLabel?: string;
  removing?: boolean;
}

export default function SongRow({ song, queue, onRemove, removeLabel, removing = false }: SongRowProps) {
  const { current, playing, playSong } = usePlayer();
  const { liked, likes, toggle } = useLike(song);
  const isCurrent = current?.id === song.id;
  const isPlaying = isCurrent && playing;
  return (
    <article className={`srow ${isCurrent ? 'is-current' : ''}`}>
      <Link to={`/song/${song.id}`} className="srow__cover" tabIndex={-1} aria-hidden="true">
        <img src={song.coverUrl} alt="" loading="lazy" />
      </Link>
      <div className="srow__main">
        <Link to={`/song/${song.id}`} className="srow__title">
          {song.title}
        </Link>
        <p className="srow__sub">
          <Link to={`/u/${song.creator.username}`}>{song.creator.displayName}</Link>
          <span aria-hidden="true"> · </span>
          {song.genre}
        </p>
      </div>
      <span className="srow__col">{song.bpm} BPM</span>
      <button
        type="button"
        className={`likebtn ${liked ? 'is-liked' : ''}`}
        onClick={() => void toggle()}
        aria-pressed={liked}
        aria-label={liked ? `Quitar me gusta a ${song.title}` : `Dar me gusta a ${song.title}`}
      >
        <HeartIcon filled={liked} size={15} />
        <span>{formatCount(likes)}</span>
      </button>
      {onRemove && (
        <button
          type="button"
          className="icon-btn icon-btn--danger"
          onClick={() => onRemove(song)}
          disabled={removing}
          aria-label={removeLabel ?? `Quitar ${song.title}`}
          title={removeLabel ?? 'Quitar'}
        >
          <Icon name="xmark" size={18} />
        </button>
      )}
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
