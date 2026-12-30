import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import SongCard from '@/components/SongCard';
import { Avatar, EmptyPanel, Icon } from '@/components/ui';
import { getCachedPublicListById } from '@/lib/cached-queries';

export const revalidate = 300;

/** ISR on-demand: sin rutas conocidas en build (no consulta la BD). */
export async function generateStaticParams() {
  return [];
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const data = await getCachedPublicListById(id);
  if (!data) return { title: 'Lista no encontrada' };
  return {
    title: data.list.name,
    description: data.list.description || `Lista pública «${data.list.name}» de ${data.list.displayName} en SloopHub.`,
  };
}

export default async function ListDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const data = await getCachedPublicListById(id);
  if (!data) notFound();
  const { list, songs } = data;

  return (
    <div className="page page--listdetail">
      <p className="breadcrumb">
        <Link className="breadcrumb__root" href="/library/lists">
          LIBRARY
        </Link>{' '}
        / TU BIBLIOTECA / <span className="breadcrumb__current">{list.name.toUpperCase()}</span>
      </p>

      <header className="list-head">
        <div className="list-head__main">
          <h1 className="page-title">{list.name}</h1>
          <p className="list-head__meta">
            <Link href={`/u/${list.username}`} className="list-head__owner">
              <Avatar seed={list.avatarSeed} size={24} />
              {list.displayName} <span>@{list.username}</span>
            </Link>
            <span className="badge badge--public">
              <Icon name="lock_open" size={14} /> Pública
            </span>
            <span className="muted">
              {list.songCount} {list.songCount === 1 ? 'canción' : 'canciones'}
            </span>
          </p>
          {list.description && <p className="list-head__desc">{list.description}</p>}
        </div>
        <div className="list-head__actions">
          <Link href="/library/lists" className="btn btn--outline btn--sm">
            <Icon name="caret_left" size={16} /> Volver a listas
          </Link>
        </div>
      </header>

      {songs.length === 0 ? (
        <EmptyPanel icon="folder" title="Esta lista aún no tiene canciones." text="Explora la biblioteca para descubrir música.">
          <Link href="/library" className="btn btn--primary">
            Explorar la biblioteca
          </Link>
        </EmptyPanel>
      ) : (
        <div className="song-grid">
          {songs.map((song) => (
            <SongCard key={song.id} song={song} queue={songs} />
          ))}
        </div>
      )}
    </div>
  );
}
