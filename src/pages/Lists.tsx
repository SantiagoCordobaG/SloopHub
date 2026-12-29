import { useCallback, useEffect, useId, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  errorMessage,
  listsApi,
  meApi,
  usersApi,
  type ListInfo,
  type SongSummary,
} from '../api';
import ListCard from '../components/ListCard';
import Modal from '../components/Modal';
import SongCard from '../components/SongCard';
import { EmptyPanel, ErrorPanel, Icon, SectionTitle, Skeleton } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

export default function Lists() {
  const { user, loading: authLoading, openAuth } = useAuth();
  const { toast } = useToast();
  const uid = useId();
  const [lists, setLists] = useState<ListInfo[]>([]);
  const [likes, setLikes] = useState<SongSummary[]>([]);
  const [mySongs, setMySongs] = useState<SongSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshFlag, setRefreshFlag] = useState(0);
  const [modalOpen, setModalOpen] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [isPublic, setIsPublic] = useState(false);
  const [creating, setCreating] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const load = useCallback(() => {
    if (!user) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError(null);
    Promise.all([listsApi.mine(), meApi.likes(), usersApi.get(user.username)])
      .then(([listsRes, likesRes, profileRes]) => {
        if (cancelled) return;
        setLists(listsRes.lists);
        setLikes(likesRes.items);
        setMySongs(profileRes.songs);
      })
      .catch((err) => {
        if (!cancelled) setError(errorMessage(err));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [user]);

  useEffect(() => load(), [load, refreshFlag]);

  const onCreate = async (event: FormEvent) => {
    event.preventDefault();
    const clean = name.trim();
    if (!clean) {
      setFormError('El nombre es obligatorio.');
      return;
    }
    setCreating(true);
    setFormError(null);
    try {
      const { list } = await listsApi.create({ name: clean, description: description.trim(), isPublic });
      setLists((prev) => [list, ...prev]);
      setModalOpen(false);
      setName('');
      setDescription('');
      setIsPublic(false);
      toast(`Lista «${list.name}» creada.`, 'success');
    } catch (err) {
      setFormError(errorMessage(err));
    } finally {
      setCreating(false);
    }
  };

  if (authLoading) {
    return (
      <div className="page">
        <h1 className="page-title">Tu biblioteca</h1>
        <Skeleton className="skeleton--row" />
        <Skeleton className="skeleton--section" />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="page">
        <h1 className="page-title">Tu biblioteca</h1>
        <div className="access-cta">
          <Icon name="library" size={40} />
          <p className="access-cta__text">
            Entra para ver tus listas, las canciones que te gustan y todo lo que has publicado.
          </p>
          <div className="modal__actions">
            <button type="button" className="btn btn--primary" onClick={() => openAuth('login')}>
              ENTRAR
            </button>
            <button type="button" className="btn btn--outline" onClick={() => openAuth('register')}>
              Crear cuenta
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="page page--lists">
      <p className="breadcrumb">
        <span className="breadcrumb__root">LIBRARY</span> / TU BIBLIOTECA
      </p>
      <h1 className="page-title">Tu biblioteca</h1>
      <p className="page-lead">
        Sesión iniciada como <strong>{user.displayName}</strong> (@{user.username}).
      </p>

      {error && <ErrorPanel message={`No se pudo cargar tu biblioteca: ${error}`} onRetry={() => setRefreshFlag((n) => n + 1)} />}

      <section className="home-section" id="mis-listas" aria-labelledby="lists-title">
        <div className="section-title section-title--action">
          <h2 id="lists-title">Mis listas</h2>
          <button type="button" className="btn btn--primary btn--sm" onClick={() => setModalOpen(true)}>
            <Icon name="plus" size={16} /> Nueva lista
          </button>
        </div>
        {loading ? (
          <div className="lists-grid">
            {Array.from({ length: 3 }).map((_, i) => (
              <Skeleton key={i} className="skeleton--listcard" />
            ))}
          </div>
        ) : lists.length === 0 ? (
          <EmptyPanel icon="folder" title="Todavía no has creado ninguna lista." text="Crea una para organizar tus canciones favoritas.">
            <button type="button" className="btn btn--primary" onClick={() => setModalOpen(true)}>
              <Icon name="plus" size={16} /> Nueva lista
            </button>
          </EmptyPanel>
        ) : (
          <div className="lists-grid">
            {lists.map((list) => (
              <ListCard key={list.id} list={list} />
            ))}
          </div>
        )}
      </section>

      <section className="home-section" id="me-gusta" aria-labelledby="likes-title">
        <SectionTitle title="Me gusta" id="likes-title" />
        {loading ? (
          <div className="song-grid">
            {Array.from({ length: 4 }).map((_, i) => (
              <div className="card" key={i}>
                <Skeleton className="skeleton--cover" />
                <Skeleton className="skeleton--line" />
              </div>
            ))}
          </div>
        ) : likes.length === 0 ? (
          <EmptyPanel icon="star" title="Aún no te gusta ninguna canción." text="Marca el corazón en cualquier canción para guardarla aquí.">
            <Link to="/library" className="btn btn--outline">
              Ir a la biblioteca
            </Link>
          </EmptyPanel>
        ) : (
          <div className="song-grid">
            {likes.map((song) => (
              <SongCard key={song.id} song={song} queue={likes} />
            ))}
          </div>
        )}
      </section>

      <section className="home-section" id="mis-canciones" aria-labelledby="mysongs-title">
        <SectionTitle title="Mis canciones" to="/upload" linkLabel="SUBIR" id="mysongs-title" />
        {loading ? (
          <Skeleton className="skeleton--row" />
        ) : mySongs.length === 0 ? (
          <EmptyPanel icon="disc" title="Todavía no has publicado canciones." text="Sube tu primer .sloopsong para verlo aquí.">
            <Link to="/upload" className="btn btn--primary">
              Subir canción
            </Link>
          </EmptyPanel>
        ) : (
          <div className="song-grid">
            {mySongs.map((song) => (
              <SongCard key={song.id} song={song} queue={mySongs} />
            ))}
          </div>
        )}
      </section>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Nueva lista"
        titleId="new-list-title"
      >
        <form className="form" onSubmit={onCreate} noValidate>
          <div className="field">
            <label htmlFor={`${uid}-name`}>Nombre</label>
            <input
              id={`${uid}-name`}
              type="text"
              maxLength={40}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Techno, Quiero hacerlas…"
              data-autofocus
            />
          </div>
          <div className="field">
            <label htmlFor={`${uid}-desc`}>Descripción (opcional)</label>
            <textarea
              id={`${uid}-desc`}
              rows={3}
              maxLength={300}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>
          <label className="checkrow">
            <input type="checkbox" checked={isPublic} onChange={(e) => setIsPublic(e.target.checked)} />
            <span>Lista pública (visible en tu perfil)</span>
          </label>
          {formError && (
            <p className="form-error" role="alert">
              <Icon name="warning" size={16} /> {formError}
            </p>
          )}
          <div className="modal__actions">
            <button type="button" className="btn btn--outline" onClick={() => setModalOpen(false)}>
              Cancelar
            </button>
            <button type="submit" className="btn btn--primary" disabled={creating}>
              {creating ? 'Creando…' : 'Crear lista'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
