import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { errorMessage, exploreApi, type ExploreResponse } from '../api';
import SongCard from '../components/SongCard';
import { Avatar, ErrorPanel, SectionTitle, Skeleton } from '../components/ui';
import { formatCount, genreColor } from '../format';

export default function Explore() {
  const [data, setData] = useState<ExploreResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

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

  return (
    <div className="page page--explore">
      <p className="breadcrumb">
        <span className="breadcrumb__root">EXPLORE</span>
      </p>
      <h1 className="page-title">Explorar</h1>
      <p className="page-lead">Lo más escuchado, lo recién llegado, géneros y creadores de la comunidad.</p>

      {loading && !data ? (
        <>
          <Skeleton className="skeleton--section" />
          <div className="song-grid">
            {Array.from({ length: 6 }).map((_, i) => (
              <div className="card" key={i}>
                <Skeleton className="skeleton--cover" />
                <Skeleton className="skeleton--line" />
              </div>
            ))}
          </div>
        </>
      ) : error && !data ? (
        <ErrorPanel message={`No se pudo cargar Explorar: ${error}`} onRetry={load} />
      ) : data ? (
        <>
          <section className="home-section">
            <SectionTitle title="Tendencias" to="/library?browse=trending" />
            <div className="song-grid">
              {data.trending.map((song) => (
                <SongCard key={song.id} song={song} queue={data.trending} />
              ))}
            </div>
          </section>

          <section className="home-section">
            <SectionTitle title="Recién subidas" to="/library?browse=newest&sort=newest" />
            <div className="song-grid">
              {data.newest.map((song) => (
                <SongCard key={song.id} song={song} queue={data.newest} />
              ))}
            </div>
          </section>

          <section className="home-section">
            <SectionTitle title="Géneros" />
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

          <section className="home-section">
            <SectionTitle title="Creadores" />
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
        </>
      ) : null}
    </div>
  );
}
