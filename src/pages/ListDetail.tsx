import { useCallback, useEffect, useId, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ApiError, errorMessage, listsApi, type ListDetailResponse, type SongSummary } from '../api';
import ConfirmDialog from '../components/ConfirmDialog';
import Modal from '../components/Modal';
import SongCard from '../components/SongCard';
import SongRow from '../components/SongRow';
import { Avatar, EmptyPanel, ErrorPanel, Icon, Skeleton } from '../components/ui';
import { useToast } from '../context/ToastContext';

export default function ListDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { toast } = useToast();
  const uid = useId();
  const [data, setData] = useState<ListDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [refreshFlag, setRefreshFlag] = useState(0);
  const [view, setView] = useState<'grid' | 'list'>('grid');
  const [editOpen, setEditOpen] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [isPublic, setIsPublic] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [removingId, setRemovingId] = useState<number | null>(null);

  const load = useCallback(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    setNotFound(false);
    listsApi
      .get(id ?? '')
      .then((res) => {
        if (!cancelled) {
          setData(res);
          setName(res.list.name);
          setDescription(res.list.description);
          setIsPublic(res.list.isPublic);
        }
      })
      .catch((err) => {
        if (cancelled) return;
        if (err instanceof ApiError && err.status === 404) setNotFound(true);
        else setError(errorMessage(err));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [id]);

  useEffect(() => load(), [load, refreshFlag]);

  const onSave = async (event: FormEvent) => {
    event.preventDefault();
    if (!data) return;
    if (!name.trim()) {
      setFormError('El nombre es obligatorio.');
      return;
    }
    setSaving(true);
    setFormError(null);
    try {
      const res = await listsApi.update(data.list.id, {
        name: name.trim(),
        description: description.trim(),
        isPublic,
      });
      setData((prev) => (prev ? { ...prev, list: res.list } : prev));
      setEditOpen(false);
      toast('Lista actualizada.', 'success');
    } catch (err) {
      setFormError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const onDelete = async () => {
    if (!data) return;
    setDeleting(true);
    try {
      await listsApi.remove(data.list.id);
      toast(`Lista «${data.list.name}» eliminada.`, 'success');
      navigate('/library/lists');
    } catch (err) {
      toast(errorMessage(err), 'error');
      setDeleting(false);
      setConfirmOpen(false);
    }
  };

  const onRemoveSong = async (song: SongSummary) => {
    if (!data || removingId !== null) return;
    setRemovingId(song.id);
    try {
      const res = await listsApi.removeSong(data.list.id, song.id);
      setData((prev) =>
        prev
          ? {
              list: { ...prev.list, songCount: res.songCount },
              songs: prev.songs.filter((s) => s.id !== song.id),
            }
          : prev,
      );
      toast(`«${song.title}» quitada de la lista.`, 'info');
    } catch (err) {
      toast(errorMessage(err), 'error');
    } finally {
      setRemovingId(null);
    }
  };

  if (loading) {
    return (
      <div className="page">
        <Skeleton className="skeleton--title" />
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
        <EmptyPanel icon="lock" title="Lista no encontrada" text="No existe o es privada y no tienes acceso a ella.">
          <Link to="/library/lists" className="btn btn--primary">
            Volver a tu biblioteca
          </Link>
        </EmptyPanel>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="page">
        <ErrorPanel message={`No se pudo cargar la lista: ${error ?? 'respuesta vacía'}`} onRetry={() => setRefreshFlag((n) => n + 1)} />
      </div>
    );
  }

  const { list, songs } = data;

  return (
    <div className="page page--listdetail">
      <p className="breadcrumb">
        <Link className="breadcrumb__root" to="/library/lists">
          LIBRARY
        </Link>{' '}
        / TU BIBLIOTECA / <span className="breadcrumb__current">{list.name.toUpperCase()}</span>
      </p>

      <header className="list-head">
        <div className="list-head__main">
          <h1 className="page-title">{list.name}</h1>
          <p className="list-head__meta">
            <Link to={`/u/${list.username}`} className="list-head__owner">
              <Avatar seed={list.avatarSeed} size={24} />
              {list.displayName} <span>@{list.username}</span>
            </Link>
            <span className={`badge ${list.isPublic ? 'badge--public' : 'badge--private'}`}>
              <Icon name={list.isPublic ? 'lock_open' : 'lock'} size={14} />
              {list.isPublic ? 'Pública' : 'Privada'}
            </span>
            <span className="muted">
              {list.songCount} {list.songCount === 1 ? 'canción' : 'canciones'}
            </span>
          </p>
          {list.description && <p className="list-head__desc">{list.description}</p>}
        </div>
        {list.isOwner && (
          <div className="list-head__actions">
            <button
              type="button"
              className="btn btn--outline btn--sm"
              onClick={() => {
                setName(list.name);
                setDescription(list.description);
                setIsPublic(list.isPublic);
                setFormError(null);
                setEditOpen(true);
              }}
            >
              <Icon name="pencil" size={16} /> Editar
            </button>
            <button type="button" className="btn btn--danger-outline btn--sm" onClick={() => setConfirmOpen(true)}>
              <Icon name="trash" size={16} /> Eliminar
            </button>
          </div>
        )}
      </header>

      <div className="list-toolbar only-desktop">
        <span className="muted">
          {songs.length} {songs.length === 1 ? 'canción' : 'canciones'} en la lista
        </span>
        <div className="viewtoggle" role="group" aria-label="Vista de la lista">
          <button
            type="button"
            className={`icon-btn ${view === 'list' ? 'is-active' : ''}`}
            aria-pressed={view === 'list'}
            aria-label="Vista de lista"
            onClick={() => setView('list')}
          >
            <Icon name="menu" size={18} />
          </button>
          <button
            type="button"
            className={`icon-btn ${view === 'grid' ? 'is-active' : ''}`}
            aria-pressed={view === 'grid'}
            aria-label="Vista de cuadrícula"
            onClick={() => setView('grid')}
          >
            <Icon name="grid_2x2" size={18} />
          </button>
        </div>
      </div>

      {songs.length === 0 ? (
        <EmptyPanel icon="folder" title="Esta lista aún no tiene canciones." text="Añade canciones desde la ficha de cualquier canción.">
          <Link to="/library" className="btn btn--primary">
            Explorar la biblioteca
          </Link>
        </EmptyPanel>
      ) : view === 'list' ? (
        <div className="srow-list">
          {songs.map((song) => (
            <SongRow
              key={song.id}
              song={song}
              queue={songs}
              onRemove={list.isOwner ? (s) => void onRemoveSong(s) : undefined}
              removeLabel={`Quitar ${song.title} de la lista`}
              removing={removingId === song.id}
            />
          ))}
        </div>
      ) : (
        <div className="song-grid">
          {songs.map((song) => (
            <div key={song.id} className="grid-item">
              <SongCard song={song} queue={songs} />
              {list.isOwner && (
                <button
                  type="button"
                  className="btn btn--outline btn--sm btn--block grid-item__remove"
                  onClick={() => void onRemoveSong(song)}
                  disabled={removingId === song.id}
                  aria-label={`Quitar ${song.title} de la lista`}
                >
                  <Icon name="xmark" size={14} /> {removingId === song.id ? 'Quitando…' : 'Quitar'}
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      <Modal open={editOpen} onClose={() => setEditOpen(false)} title="Editar lista" titleId="edit-list-title">
        <form className="form" onSubmit={onSave} noValidate>
          <div className="field">
            <label htmlFor={`${uid}-name`}>Nombre</label>
            <input
              id={`${uid}-name`}
              type="text"
              maxLength={40}
              value={name}
              onChange={(e) => setName(e.target.value)}
              data-autofocus
            />
          </div>
          <div className="field">
            <label htmlFor={`${uid}-desc`}>Descripción</label>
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
            <button type="button" className="btn btn--outline" onClick={() => setEditOpen(false)}>
              Cancelar
            </button>
            <button type="submit" className="btn btn--primary" disabled={saving}>
              {saving ? 'Guardando…' : 'Guardar cambios'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={confirmOpen}
        title="Eliminar lista"
        message={`¿Seguro que quieres eliminar «${list.name}»? Las canciones no se borran, solo la lista.`}
        confirmLabel="Eliminar lista"
        busy={deleting}
        onConfirm={() => void onDelete()}
        onCancel={() => setConfirmOpen(false)}
      />
    </div>
  );
}
