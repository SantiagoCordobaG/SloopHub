import { Skeleton } from '@/components/ui';

/** Esqueleto propio de la lista de listas públicas (no hereda los filtros de /library). */
export default function ListsLoading() {
  return (
    <div className="page page--lists" role="status" aria-busy="true">
      <p className="breadcrumb">
        <Skeleton className="skeleton--crumb" />
      </p>
      <Skeleton className="skeleton--title" />
      <Skeleton className="skeleton--line" />

      <section className="home-section" aria-hidden="true">
        <Skeleton className="skeleton--section" />
        <div className="lists-grid">
          {Array.from({ length: 6 }, (_, i) => (
            <Skeleton key={i} className="skeleton--listcard" />
          ))}
        </div>
      </section>
      <span className="sr-only">Cargando listas públicas…</span>
    </div>
  );
}
