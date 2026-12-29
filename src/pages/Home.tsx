import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { exploreApi, errorMessage, type ExploreResponse, type SongSummary } from '../api';
import SongCard, { PlayButton } from '../components/SongCard';
import { Avatar, ErrorPanel, HeartIcon, SectionTitle, Skeleton } from '../components/ui';
import { usePlayer } from '../context/PlayerContext';
import { formatCount, formatTime, genreColor } from '../format';
import { useLike } from '../hooks/useLike';

function Hero({ song, queue }: { song: SongSummary; queue: SongSummary[] }) {
  const { current, playing, time, duration } = usePlayer();
  const { liked, likes, toggle } = useLike(song);
  const isCurrent = current?.id === song.id;
  const dur = isCurrent && duration ? duration : song.durationSec;
  const pct = isCurrent && dur > 0 ? Math.min(100, (time / dur) * 100) : 0;

  return (
    <section className="hero" aria-labelledby="hero-title">
      <div className="hero__media">
        <img className="hero__img" src={song.coverUrl} alt={`Portada de ${song.title}`} />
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
            <Link to={`/song/${song.id}`}>{song.title}</Link>
          </h2>
          <p className="hero__creator">
            por <Link to={`/u/${song.creator.username}`}>{song.creator.displayName}</Link>
            <span aria-hidden="true"> · </span>
            {song.bpm} BPM
          </p>
        </div>
        <div className="hero__actions">
          <button
            type="button"
            className={`hero__like ${liked ? 'is-liked' : ''}`}
            onClick={() => void toggle()}
            aria-pressed={liked}
            aria-label={liked ? `Quitar me gusta a ${song.title}` : `Dar me gusta a ${song.title}`}
          >
            <HeartIcon filled={liked} size={22} />
            <span>{formatCount(likes)}</span>
          </button>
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

function HomeSkeleton() {
  return (
    <div className="page" aria-label="Cargando inicio">
      <Skeleton className="skeleton--hero" />
      <Skeleton className="skeleton--section" />
      <div className="song-grid">
        {Array.from({ length: 6 }).map((_, i) => (
          <div className="card" key={i}>
            <Skeleton className="skeleton--cover" />
            <Skeleton className="skeleton--line" />
          </div>
        ))}
      </div>
    </div>
  );
}

export default function Home() {
  const [data, setData] = useState<ExploreResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(() => {
    setLoading(true);
    setError(null);
    exploreApi
      .get()
      .then((res) => setData(res))
      .catch((err) => setError(errorMessage(err)))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (loading && !data) return <HomeSkeleton />;
  if (error && !data) {
    return (
      <div className="page">
        <ErrorPanel message={`No se pudo cargar el inicio: ${error}`} onRetry={load} />
      </div>
    );
  }
  if (!data) return null;

  const featured =
    data.trending.find((s) => s.hasAudio) ?? data.trending[0] ?? data.newest.find((s) => s.hasAudio) ?? data.newest[0];

  return (
    <div className="page page--home">
      <h1 className="sr-only">SloopHub — Inicio</h1>
      {featured && <Hero song={featured} queue={data.trending} />}

      <section className="home-section" aria-labelledby="home-trending">
        <SectionTitle title="Tendencias" to="/library?browse=trending" id="home-trending" />
        <div className="only-mobile hrow" aria-label="Canciones en tendencia">
          {data.trending.map((song) => (
            <SongCard key={song.id} song={song} queue={data.trending} compact />
          ))}
        </div>
        <div className="only-desktop song-grid song-grid--home">
          {data.trending.map((song) => (
            <SongCard key={song.id} song={song} queue={data.trending} />
          ))}
        </div>
      </section>

      <section className="home-section" aria-labelledby="home-newest">
        <SectionTitle title="Recién subidas" to="/library?browse=newest&sort=newest" id="home-newest" />
        <div className="only-mobile hrow" aria-label="Canciones recién subidas">
          {data.newest.map((song) => (
            <SongCard key={song.id} song={song} queue={data.newest} compact />
          ))}
        </div>
        <div className="only-desktop song-grid song-grid--home">
          {data.newest.map((song) => (
            <SongCard key={song.id} song={song} queue={data.newest} />
          ))}
        </div>
      </section>

      <section className="home-section" aria-labelledby="home-genres">
        <SectionTitle title="Géneros" to="/explore" id="home-genres" />
        <ul className="genre-chips">
          {data.genres.map((g) => (
            <li key={g.name}>
              <Link className="genre-chip" to={`/library?genre=${encodeURIComponent(g.name)}`}>
                <span className="genre-chip__dot" style={{ background: genreColor(g.name) }} aria-hidden="true" />
                {g.name}
                <span className="genre-chip__count">{g.count}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section className="home-section" aria-labelledby="home-creators">
        <SectionTitle title="Creadores" to="/explore" id="home-creators" />
        <div className="creator-grid">
          {data.creators.map((c) => (
            <Link key={c.username} to={`/u/${c.username}`} className="creator-card">
              <Avatar seed={c.avatarSeed} size={48} />
              <span className="creator-card__text">
                <span className="creator-card__name">{c.displayName}</span>
                <span className="creator-card__meta">
                  @{c.username} · {formatCount(c.totalLikes)} me gusta · {c.songCount} canciones
                </span>
              </span>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
