import { CardSkeleton, Skeleton } from '@/components/ui';

/** Esqueleto propio de una lista pública concreta. */
export default function ListDetailLoading() {
  return (
    <div className="page page--listdetail" role="status" aria-busy="true">
      <p className="breadcrumb">
        <Skeleton className="skeleton--crumb" />
      </p>
      <header className="list-head" aria-hidden="true">
        <div className="list-head__main">
          <Skeleton className="skeleton--title" />
          <Skeleton className="skeleton--line" />
          <Skeleton className="skeleton--line skeleton--short" />
        </div>
      </header>
      <div className="song-grid" aria-hidden="true">
        {Array.from({ length: 8 }, (_, i) => (
          <CardSkeleton key={i} />
        ))}
      </div>
      <span className="sr-only">Cargando lista…</span>
    </div>
  );
}
