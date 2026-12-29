import type { Metadata } from 'next';
import Link from 'next/link';
import ListCard from '@/components/ListCard';
import { EmptyPanel, Icon } from '@/components/ui';
import { getDb } from '@/lib/db';
import { getPublicLists } from '@/lib/queries';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Tu biblioteca',
  description: 'Listas públicas de la comunidad SloopHub.',
};

export default async function ListsPage() {
  const lists = await getPublicLists(await getDb());

  return (
    <div className="page page--lists">
      <p className="breadcrumb">
        <span className="breadcrumb__root">LIBRARY</span> / TU BIBLIOTECA
      </p>
      <h1 className="page-title">Tu biblioteca</h1>
      <p className="notice-banner">
        <Icon name="info" size={16} />
        <span>
          <strong>Solo listas públicas.</strong> Las listas personales llegarán en la siguiente fase. Mientras tanto,
          explora las listas públicas de la comunidad.
        </span>
      </p>

      <section className="home-section" aria-labelledby="lists-title">
        <div className="section-title">
          <h2 id="lists-title">Listas públicas</h2>
          <span className="muted">
            {lists.length} {lists.length === 1 ? 'lista' : 'listas'}
          </span>
        </div>
        {lists.length === 0 ? (
          <EmptyPanel icon="folder" title="Todavía no hay listas públicas." text="Cuando la comunidad publique listas, aparecerán aquí.">
            <Link href="/library" className="btn btn--primary">
              Ir a la biblioteca
            </Link>
          </EmptyPanel>
        ) : (
          <div className="lists-grid">
            {lists.map((list) => (
              <ListCard key={list.id} list={list} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
