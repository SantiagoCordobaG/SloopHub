import { CardSkeleton, Skeleton } from '@/components/ui';

/** Esqueleto instantáneo de Explorar mientras llegan tendencias, géneros y creadores. */
export default function ExploreLoading() {
  return (
    <div className="page page--explore" role="status" aria-busy="true">
      <p className="breadcrumb">
        <Skeleton className="skeleton--crumb" />
      </p>
      <Skeleton className="skeleton--title" />
      <Skeleton className="skeleton--line" />

      <section className="home-section" aria-hidden="true">
        <Skeleton className="skeleton--section" />
        <div className="song-grid">
          {Array.from({ length: 6 }, (_, i) => (
            <CardSkeleton key={i} />
          ))}
        </div>
      </section>

      <section className="home-section" aria-hidden="true">
        <Skeleton className="skeleton--section" />
        <div className="song-grid">
          {Array.from({ length: 6 }, (_, i) => (
            <CardSkeleton key={i} />
          ))}
        </div>
      </section>

      <section className="home-section" aria-hidden="true">
        <Skeleton className="skeleton--section" />
        <ul className="genre-chips">
          {Array.from({ length: 6 }, (_, i) => (
            <li key={i}>
              <Skeleton className="skeleton--line skeleton--short" />
            </li>
          ))}
        </ul>
      </section>

      <section className="home-section" aria-hidden="true">
        <Skeleton className="skeleton--section" />
        <div className="creator-grid">
          {Array.from({ length: 4 }, (_, i) => (
            <div key={i} className="creator-card">
              <Skeleton className="skeleton--line" />
            </div>
          ))}
        </div>
      </section>
      <span className="sr-only">Cargando explorar…</span>
    </div>
  );
}
