import { useEffect, useId, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { useNavigate } from 'react-router-dom';
import { GENRES, listsApi, qs, songsApi, type ListInfo } from '../api';
import { useAuth } from '../context/AuthContext';
import { Icon } from './ui';

export default function LibrarySidebar() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const uid = useId();
  const [total, setTotal] = useState<number | null>(null);
  const [firmwares, setFirmwares] = useState<string[]>([]);
  const [lists, setLists] = useState<ListInfo[]>([]);
  const [genre, setGenre] = useState('');
  const [bpmMin, setBpmMin] = useState('');
  const [bpmMax, setBpmMax] = useState('');
  const [firmware, setFirmware] = useState('');
  const [preview, setPreview] = useState(false);

  useEffect(() => {
    let cancelled = false;
    songsApi
      .list({ limit: 1, offset: 0 })
      .then((res) => {
        if (cancelled) return;
        setTotal(res.total);
        setFirmwares(res.firmwares);
      })
      .catch(() => {
        if (!cancelled) setTotal(null);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!user) {
      setLists([]);
      return;
    }
    let cancelled = false;
    listsApi
      .mine()
      .then((res) => {
        if (!cancelled) setLists(res.lists);
      })
      .catch(() => {
        if (!cancelled) setLists([]);
      });
    return () => {
      cancelled = true;
    };
  }, [user]);

  const apply = (event: FormEvent) => {
    event.preventDefault();
    const min = /^\d+$/.test(bpmMin) ? Number(bpmMin) : undefined;
    const max = /^\d+$/.test(bpmMax) ? Number(bpmMax) : undefined;
    navigate(
      `/library${qs({
        genre,
        bpmMin: min,
        bpmMax: max,
        firmware,
        preview: preview ? 1 : undefined,
      })}`,
    );
  };

  return (
    <aside className="sidebar song-sidebar" aria-label="Explorar y filtrar la biblioteca">
      <div className="side-block">
        <h2 className="side-title">BROWSE</h2>
        <nav className="side-links" aria-label="Navegar biblioteca">
          <Link to="/library" className="side-link">
            <Icon name="disc" size={16} /> All Songs
          </Link>
          <Link to="/library?browse=trending&sort=popular" className="side-link">
            <Icon name="star" size={16} /> Trending
          </Link>
          <Link to="/library?browse=newest&sort=newest" className="side-link">
            <Icon name="clock" size={16} /> New Releases
          </Link>
        </nav>
        {user && lists.length > 0 && (
          <>
            <h2 className="side-title side-title--spaced">TUS LISTAS</h2>
            <nav className="side-links" aria-label="Tus listas">
              {lists.map((list) => (
                <Link key={list.id} to={`/library/lists/${list.id}`} className="side-link side-link--list">
                  <Icon name={list.isPublic ? 'folder' : 'lock'} size={16} />
                  <span className="side-link__name">{list.name}</span>
                  <span className="side-link__count">{list.songCount}</span>
                </Link>
              ))}
            </nav>
          </>
        )}
      </div>

      <form className="side-block side-block--filters filters" onSubmit={apply}>
        <h2 className="side-title">FILTERS</h2>
        <div className="field field--compact">
          <label htmlFor={`${uid}-genre`}>Genre</label>
          <select id={`${uid}-genre`} value={genre} onChange={(e) => setGenre(e.target.value)}>
            <option value="">Todos</option>
            {GENRES.map((g) => (
              <option key={g} value={g}>
                {g}
              </option>
            ))}
          </select>
        </div>
        <div className="field field--compact">
          <span className="field__label">BPM</span>
          <div className="bpm-row">
            <input
              type="number"
              inputMode="numeric"
              min={40}
              max={240}
              placeholder="Min"
              value={bpmMin}
              onChange={(e) => setBpmMin(e.target.value)}
              aria-label="BPM mínimo"
            />
            <span aria-hidden="true">–</span>
            <input
              type="number"
              inputMode="numeric"
              min={40}
              max={240}
              placeholder="Máx"
              value={bpmMax}
              onChange={(e) => setBpmMax(e.target.value)}
              aria-label="BPM máximo"
            />
          </div>
        </div>
        <div className="field field--compact">
          <label htmlFor={`${uid}-fw`}>Firmware</label>
          <select id={`${uid}-fw`} value={firmware} onChange={(e) => setFirmware(e.target.value)}>
            <option value="">Todos</option>
            {firmwares.map((fw) => (
              <option key={fw} value={fw}>
                {fw}
              </option>
            ))}
          </select>
        </div>
        <label className="checkrow checkrow--filter">
          <input type="checkbox" checked={preview} onChange={(e) => setPreview(e.target.checked)} />
          <span>Con vista previa</span>
        </label>
        <button type="submit" className="btn btn--outline btn--block btn--sm">
          <Icon name="funnel" size={14} /> Ver en biblioteca
        </button>
      </form>

      <div className="sidebar__foot">
        <Icon name="speaker_wave_2" size={16} />
        <span>{total === null ? '— canciones' : `${total} ${total === 1 ? 'canción' : 'canciones'}`}</span>
      </div>
    </aside>
  );
}
