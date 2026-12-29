import { useEffect, useId, useState, type FormEvent } from 'react';
import { errorMessage, listsApi, type ListInfo } from '../api';
import { useToast } from '../context/ToastContext';
import Modal from './Modal';
import { Icon, Skeleton } from './ui';

interface AddToListProps {
  open: boolean;
  songId: number;
  songTitle: string;
  onClose: () => void;
}

export default function AddToList({ open, songId, songTitle, onClose }: AddToListProps) {
  const { toast } = useToast();
  const uid = useId();
  const [lists, setLists] = useState<ListInfo[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [newName, setNewName] = useState('');
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    setNewName('');
    (async () => {
      try {
        const data = await listsApi.mine(songId);
        let items = data.lists;
        if (items.some((l) => l.containsSong === undefined)) {
          // Compatibilidad con servidores sin `containsSong` en /api/lists?songId=
          items = await Promise.all(
            items.map(async (l) => {
              try {
                const detail = await listsApi.get(l.id);
                return { ...l, containsSong: detail.songs.some((s) => s.id === songId) };
              } catch {
                return { ...l, containsSong: false };
              }
            }),
          );
        }
        if (!cancelled) setLists(items);
      } catch (err) {
        if (!cancelled) setError(errorMessage(err));
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [open, songId]);

  const toggleList = async (list: ListInfo) => {
    if (busyId !== null) return;
    const wasIn = Boolean(list.containsSong);
    setBusyId(list.id);
    setLists((prev) =>
      prev.map((l) =>
        l.id === list.id
          ? { ...l, containsSong: !wasIn, songCount: Math.max(0, l.songCount + (wasIn ? -1 : 1)) }
          : l,
      ),
    );
    try {
      if (wasIn) {
        await listsApi.removeSong(list.id, songId);
        toast(`Quitada de «${list.name}».`, 'info');
      } else {
        await listsApi.addSong(list.id, songId);
        toast(`Añadida a «${list.name}».`, 'success');
      }
    } catch (err) {
      setLists((prev) =>
        prev.map((l) =>
          l.id === list.id
            ? { ...l, containsSong: wasIn, songCount: Math.max(0, l.songCount + (wasIn ? 1 : -1)) }
            : l,
        ),
      );
      toast(errorMessage(err), 'error');
    } finally {
      setBusyId(null);
    }
  };

  const createList = async (event: FormEvent) => {
    event.preventDefault();
    const name = newName.trim();
    if (!name) return;
    setCreating(true);
    try {
      const { list } = await listsApi.create({ name, isPublic: false });
      await listsApi.addSong(list.id, songId);
      setLists((prev) => [{ ...list, containsSong: true, songCount: 1 }, ...prev]);
      setNewName('');
      toast(`Lista «${name}» creada con la canción.`, 'success');
    } catch (err) {
      toast(errorMessage(err), 'error');
    } finally {
      setCreating(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title="Añadir a lista" className="modal--sheet">
      <p className="modal__lead">Elige las listas donde guardar «{songTitle}».</p>
      {loading ? (
        <div className="stack-sm" aria-label="Cargando listas">
          <Skeleton className="skeleton--row" />
          <Skeleton className="skeleton--row" />
        </div>
      ) : error ? (
        <p className="form-error" role="alert">
          <Icon name="warning" size={16} /> {error}
        </p>
      ) : lists.length === 0 ? (
        <p className="muted">Aún no tienes listas. Crea la primera aquí abajo.</p>
      ) : (
        <ul className="checklist">
          {lists.map((list) => (
            <li key={list.id}>
              <label className="checkrow">
                <input
                  type="checkbox"
                  checked={Boolean(list.containsSong)}
                  disabled={busyId !== null}
                  onChange={() => void toggleList(list)}
                />
                <span className="checkrow__name">{list.name}</span>
                <span className="checkrow__count">{list.songCount} canciones</span>
                {!list.isPublic && <Icon name="lock" size={14} />}
              </label>
            </li>
          ))}
        </ul>
      )}
      <form className="newlist-form" onSubmit={createList}>
        <label className="sr-only" htmlFor={`${uid}-newlist`}>
          Nueva lista
        </label>
        <input
          id={`${uid}-newlist`}
          type="text"
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          placeholder="Nueva lista (privada)"
          maxLength={40}
        />
        <button
          type="submit"
          className="btn btn--outline"
          disabled={creating || newName.trim().length === 0}
          aria-label="Crear lista y añadir canción"
        >
          <Icon name="plus" size={16} /> {creating ? 'Creando…' : 'Crear'}
        </button>
      </form>
    </Modal>
  );
}
