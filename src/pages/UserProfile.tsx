import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ApiError, errorMessage, usersApi, type UserProfileResponse } from '../api';
import ListCard from '../components/ListCard';
import SongCard from '../components/SongCard';
import { Avatar, EmptyPanel, ErrorPanel, SectionTitle, Skeleton } from '../components/ui';
import { formatCount, formatDate } from '../format';

export default function UserProfile() {
  const { username } = useParams();
  const [data, setData] = useState<UserProfileResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [refreshFlag, setRefreshFlag] = useState(0);

  const load = useCallback(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    setNotFound(false);
    usersApi
      .get(username ?? '')
      .then((res) => {
        if (!cancelled) setData(res);
      })
      .catch((err) => {
        if (!cancelled) {
          if (err instanceof ApiError && err.status === 404) setNotFound(true);
          else setError(errorMessage(err));
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [username]);

  useEffect(() => load(), [load, refreshFlag]);

  if (loading) {
    return (
      <div className="page">
        <Skeleton className="skeleton--hero" />
        <div className="song-grid">
          {Array.from({ length: 4 }).map((_, i) => (
            <div className="card" key={i}>
              <Skeleton className="skeleton--cover" />
              <Skeleton className="skeleton--line" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (notFound) {
    return (
      <div className="page">
        <EmptyPanel icon="person" title="Creador no encontrado" text="No existe ningún perfil con ese nombre de usuario.">
          <Link to="/explore" className="btn btn--primary">
            Explorar creadores
          </Link>
        </EmptyPanel>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="page">
        <ErrorPanel message={`No se pudo cargar el perfil: ${error ?? 'respuesta vacía'}`} onRetry={() => setRefreshFlag((n) => n + 1)} />
      </div>
    );
  }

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
          {user.isSelf && (
            <div className="profile-head__actions">
              <Link to="/library/lists" className="btn btn--outline btn--sm">
                Tu biblioteca
              </Link>
              <Link to="/upload" className="btn btn--primary btn--sm">
                Subir canción
              </Link>
            </div>
          )}
        </div>
      </header>

      <section className="home-section">
        <SectionTitle title={`Canciones (${songs.length})`} />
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

      <section className="home-section">
        <SectionTitle title={`Listas ${user.isSelf ? '' : 'públicas'} (${lists.length})`} />
        {lists.length === 0 ? (
          <EmptyPanel icon="folder" title={user.isSelf ? 'Todavía no has creado ninguna lista.' : 'Sin listas públicas.'} />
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
