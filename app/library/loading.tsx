import { CardSkeleton, Skeleton } from '@/components/ui';

/** Esqueleto instantáneo de la biblioteca mientras cargan filtros y canciones. */
export default function LibraryLoading() {
  return (
    <div className="library-layout" role="status" aria-busy="true">
      <aside className="sidebar only-desktop" aria-hidden="true">
        <div className="side-block">
          <Skeleton className="skeleton--section" />
          <Skeleton className="skeleton--line" />
          <Skeleton className="skeleton--line skeleton--short" />
        </div>
        <div className="side-block side-block--filters">
          <Skeleton className="skeleton--section" />
          <Skeleton className="skeleton--line" />
          <Skeleton className="skeleton--line skeleton--short" />
          <Skeleton className="skeleton--line" />
        </div>
      </aside>
      <section className="library-main">
        <div className="library-inner">
          <p className="breadcrumb">
            <Skeleton className="skeleton--crumb" />
          </p>
          <Skeleton className="skeleton--title" />
          <div className="toolbar" aria-hidden="true">
            <Skeleton className="skeleton--line" />
            <Skeleton className="skeleton--line skeleton--short" />
          </div>
          <div className="song-grid" aria-hidden="true">
            {Array.from({ length: 12 }, (_, i) => (
              <CardSkeleton key={i} />
            ))}
          </div>
        </div>
      </section>
      <span className="sr-only">Cargando biblioteca…</span>
    </div>
  );
}
