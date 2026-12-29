import type { Metadata } from 'next';
import Link from 'next/link';
import SongCard from '@/components/SongCard';
import { Avatar, SectionTitle } from '@/components/ui';
import { getDb } from '@/lib/db';
import { formatCount, genreColor } from '@/lib/format';
import { getExplore } from '@/lib/queries';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Explorar',
  description: 'Lo más escuchado, lo recién llegado, géneros y creadores de la comunidad SloopHub.',
};

export default async function ExplorePage() {
  const data = await getExplore(await getDb());

  return (
    <div className="page page--explore">
      <p className="breadcrumb">
        <span className="breadcrumb__root">EXPLORE</span>
      </p>
      <h1 className="page-title">Explorar</h1>
      <p className="page-lead">Lo más escuchado, lo recién llegado, géneros y creadores de la comunidad.</p>

      <section className="home-section" aria-labelledby="explore-trending">
        <SectionTitle title="Tendencias" href="/library?browse=trending" id="explore-trending" />
        <div className="song-grid">
          {data.trending.map((song) => (
            <SongCard key={song.id} song={song} queue={data.trending} />
          ))}
        </div>
      </section>

      <section className="home-section" aria-labelledby="explore-newest">
        <SectionTitle title="Recién subidas" href="/library?browse=newest&sort=newest" id="explore-newest" />
        <div className="song-grid">
          {data.newest.map((song) => (
            <SongCard key={song.id} song={song} queue={data.newest} />
          ))}
        </div>
      </section>

      <section className="home-section" aria-labelledby="explore-genres">
        <SectionTitle title="Géneros" id="explore-genres" />
        <ul className="genre-chips">
          {data.genres.map((g) => (
            <li key={g.name}>
              <Link className="genre-chip" href={`/library?genre=${encodeURIComponent(g.name)}`}>
                <span className="genre-chip__dot" style={{ background: genreColor(g.name) }} aria-hidden="true" />
                {g.name}
                <span className="genre-chip__count">{g.count}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section className="home-section" aria-labelledby="explore-creators">
        <SectionTitle title="Creadores" id="explore-creators" />
        <div className="creator-grid">
          {data.creators.map((c) => (
            <Link key={c.username} href={`/u/${c.username}`} className="creator-card">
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
