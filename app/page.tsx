import type { Metadata } from 'next';
import Link from 'next/link';
import Hero from '@/components/Hero';
import SongCard from '@/components/SongCard';
import { Avatar, SectionTitle } from '@/components/ui';
import { getDb } from '@/lib/db';
import { formatCount, genreColor } from '@/lib/format';
import { getExplore } from '@/lib/queries';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: { absolute: 'SloopHub — Biblioteca de la comunidad FM-1' },
};

export default async function HomePage() {
  const data = await getExplore(await getDb());
  const featured =
    data.trending.find((s) => s.hasAudio) ?? data.trending[0] ?? data.newest.find((s) => s.hasAudio) ?? data.newest[0];

  return (
    <div className="page page--home">
      <h1 className="sr-only">SloopHub — Inicio</h1>
      {featured && <Hero song={featured} queue={data.trending} />}

      <section className="home-section" aria-labelledby="home-trending">
        <SectionTitle title="Tendencias" href="/library?browse=trending" id="home-trending" />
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
        <SectionTitle title="Recién subidas" href="/library?browse=newest&sort=newest" id="home-newest" />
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
        <SectionTitle title="Géneros" href="/explore" id="home-genres" />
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

      <section className="home-section" aria-labelledby="home-creators">
        <SectionTitle title="Creadores" href="/explore" id="home-creators" />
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
