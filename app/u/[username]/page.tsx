import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import ListCard from '@/components/ListCard';
import SongCard from '@/components/SongCard';
import { Avatar, EmptyPanel, SectionTitle } from '@/components/ui';
import { formatCount, formatDate } from '@/lib/format';
import { getCachedProfile } from '@/lib/cached-queries';

export const revalidate = 300;

/** ISR on-demand: sin rutas conocidas en build (no consulta la BD). */
export async function generateStaticParams() {
  return [];
}

export async function generateMetadata({ params }: { params: Promise<{ username: string }> }): Promise<Metadata> {
  const { username } = await params;
  const data = await getCachedProfile(username);
  if (!data) return { title: 'Creador no encontrado' };
  return {
    title: `${data.user.displayName} (@${data.user.username})`,
    description: data.user.bio || `Perfil de ${data.user.displayName} en SloopHub: ${data.user.songCount} canciones y ${data.user.totalLikes} me gusta.`,
  };
}

export default async function ProfilePage({ params }: { params: Promise<{ username: string }> }) {
  const { username } = await params;
  const data = await getCachedProfile(username);
  if (!data) notFound();
  const { user, songs, lists } = data;

  return (
    <div className="page page--profile">
      <header className="profile-head">
        <Avatar seed={user.avatarSeed} size={96} alt={`Avatar de ${user.displayName}`} />
        <div className="profile-head__info">
          <p className="breadcrumb">
            <span className="breadcrumb__root">CREADOR</span> / @{user.username}
          </p>
          <h1 className="page-title">{user.displayName}</h1>
          <p className="profile-head__user">
            @{user.username} · se unió el {formatDate(user.createdAt)}
          </p>
          {user.bio && <p className="profile-head__bio">{user.bio}</p>}
          <dl className="profile-stats">
            <div>
              <dt>Likes recibidos</dt>
              <dd>{formatCount(user.totalLikes)}</dd>
            </div>
            <div>
              <dt>Canciones</dt>
              <dd>{formatCount(user.songCount)}</dd>
            </div>
          </dl>
        </div>
      </header>

      <section className="home-section" aria-labelledby="profile-songs">
        <SectionTitle title={`Canciones (${songs.length})`} id="profile-songs" />
        {songs.length === 0 ? (
          <EmptyPanel icon="disc" title="Todavía no ha publicado canciones." />
        ) : (
          <div className="song-grid">
            {songs.map((song) => (
              <SongCard key={song.id} song={song} queue={songs} />
            ))}
          </div>
        )}
      </section>

      <section className="home-section" aria-labelledby="profile-lists">
        <SectionTitle title={`Listas públicas (${lists.length})`} id="profile-lists" />
        {lists.length === 0 ? (
          <EmptyPanel icon="folder" title="Sin listas públicas." />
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
