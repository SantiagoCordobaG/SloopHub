import { useCallback, useEffect, useId, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { errorMessage, listsApi, songsApi, type ListInfo, type SongListResponse } from '../api';
import SongCard from '../components/SongCard';
import SongRow from '../components/SongRow';
import Modal from '../components/Modal';
import { CardSkeleton, EmptyPanel, ErrorPanel, Icon, Skeleton } from '../components/ui';
import { useAuth } from '../context/AuthContext';

const PAGE_SIZE = 24;

function isValidBpm(raw: string): number | undefined {
  if (!/^\d+$/.test(raw)) return undefined;
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 0 || n > 400) return undefined;
  return n;
}

export default function Library() {
  const [params, setParams] = useSearchParams();
  const { user } = useAuth();
  const uid = useId();
  const [sheetOpen, setSheetOpen] = useState(false);
  const [data, setData] = useState<SongListResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [userLists, setUserLists] = useState<ListInfo[]>([]);
  const [refreshFlag, setRefreshFlag] = useState(0);

  const q = params.get('q') ?? '';
  const genre = params.get('genre') ?? '';
  const bpmMin = params.get('bpmMin') ?? '';
  const bpmMax = params.get('bpmMax') ?? '';
  const firmware = params.get('firmware') ?? '';
  const sort = params.get('sort') === 'newest' ? 'newest' : 'popular';
  const browse = params.get('browse') ?? 'all';
  const view = params.get('view') === 'list' ? 'list' : 'grid';
  const preview = params.get('preview') === '1';

  const updateParams = useCallback(
    (patch: Record<string, string | null>, replace = true) => {
      setParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          for (const [key, value] of Object.entries(patch)) {
            if (value === null || value === '') next.delete(key);
            else next.set(key, value);
          }
          return next;
        },
        { replace },
      );
    },
    [setParams],
  );

  const clearFilters = useCallback(() => {
    const next = new URLSearchParams();
    if (view === 'list') next.set('view', 'list');
    setParams(next, { replace: true });
  }, [setParams, view]);

  const requestParams = useMemo(
    () => ({
      q: q || undefined,
      genre: genre || undefined,
      bpmMin: isValidBpm(bpmMin),
      bpmMax: isValidBpm(bpmMax),
      firmware: firmware || undefined,
      sort,
    }),
    [q, genre, bpmMin, bpmMax, firmware, sort],
  );

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    songsApi
      .list({ ...requestParams, limit: PAGE_SIZE, offset: 0 })
      .then((res) => {
        if (!cancelled) setData(res);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(errorMessage(err));
          setData(null);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [requestParams, refreshFlag]);

  useEffect(() => {
    if (!user) {
      setUserLists([]);
      return;
    }
    let cancelled = false;
    listsApi
      .mine()
      .then((res) => {
        if (!cancelled) setUserLists(res.lists);
      })
      .catch(() => {
        if (!cancelled) setUserLists([]);
      });
    return () => {
      cancelled = true;
    };
  }, [user]);

  const loadMore = async () => {
    if (!data || loadingMore) return;
    setLoadingMore(true);
    try {
      const res = await songsApi.list({ ...requestParams, limit: PAGE_SIZE, offset: data.items.length });
      setData((prev) =>
        prev ? { ...prev, items: [...prev.items, ...res.items], total: res.total } : res,
      );
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoadingMore(false);
    }
  };

  const genres = data?.genres ?? [];
  const firmwares = data?.firmwares ?? [];
  const displayed = useMemo(
    () => (data ? (preview ? data.items.filter((s) => s.hasAudio) : data.items) : []),
    [data, preview],
  );

  const browseLabel =
    browse === 'trending' ? 'TRENDING' : browse === 'newest' ? 'NEW RELEASES' : 'ALL SONGS';
  const hasActiveFilters = Boolean(q || genre || bpmMin || bpmMax || firmware || preview);

  const renderFilters = (prefix: string) => (
    <div className="filters">
      <div className="side-block">
        <h2 className="side-title">BROWSE</h2>
        <nav className="side-links" aria-label="Navegar biblioteca">
          <Link
            to="/library"
            className={`side-link ${browse === 'all' ? 'is-active' : ''}`}
            aria-current={browse === 'all' ? 'page' : undefined}
          >
            <Icon name="disc" size={16} /> All Songs
          </Link>
          <Link
            to="/library?browse=trending&sort=popular"
            className={`side-link ${browse === 'trending' ? 'is-active' : ''}`}
            aria-current={browse === 'trending' ? 'page' : undefined}
          >
            <Icon name="star" size={16} /> Trending
          </Link>
          <Link
            to="/library?browse=newest&sort=newest"
            className={`side-link ${browse === 'newest' ? 'is-active' : ''}`}
            aria-current={browse === 'newest' ? 'page' : undefined}
          >
            <Icon name="clock" size={16} /> New Releases
          </Link>
        </nav>
        {user && userLists.length > 0 && (
          <>
            <h2 className="side-title side-title--spaced">TUS LISTAS</h2>
            <nav className="side-links" aria-label="Tus listas">
              {userLists.map((list) => (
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

      <div className="side-block side-block--filters">
        <h2 className="side-title">FILTERS</h2>
        <div className="field field--compact">
          <label htmlFor={`${prefix}-genre`}>Genre</label>
          <select
            id={`${prefix}-genre`}
            value={genre}
            onChange={(e) => updateParams({ genre: e.target.value, browse: null })}
          >
            <option value="">Todos</option>
            {genres.map((g) => (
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
              onChange={(e) => updateParams({ bpmMin: e.target.value })}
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
              onChange={(e) => updateParams({ bpmMax: e.target.value })}
              aria-label="BPM máximo"
            />
          </div>
        </div>
        <div className="field field--compact">
          <label htmlFor={`${prefix}-fw`}>Firmware</label>
          <select id={`${prefix}-fw`} value={firmware} onChange={(e) => updateParams({ firmware: e.target.value })}>
            <option value="">Todos</option>
            {firmwares.map((fw) => (
              <option key={fw} value={fw}>
                {fw}
              </option>
            ))}
          </select>
        </div>
        <label className="checkrow checkrow--filter">
          <input
            type="checkbox"
            checked={preview}
            onChange={(e) => updateParams({ preview: e.target.checked ? '1' : null })}
          />
          <span>Con vista previa</span>
        </label>
        <button type="button" className="btn btn--outline btn--block btn--sm" onClick={clearFilters}>
          <Icon name="funnel" size={14} /> Limpiar filtros
        </button>
      </div>
    </div>
  );

  return (
    <div className="library-layout">
      <aside className="sidebar only-desktop" aria-label="Navegación y filtros de la biblioteca">
        {renderFilters('side')}
        <div className="sidebar__foot">
          <Icon name="speaker_wave_2" size={16} />
          <span>
            {data
              ? `${preview ? displayed.length : data.total} ${(preview ? displayed.length : data.total) === 1 ? 'canción' : 'canciones'}`
              : '— canciones'}
          </span>
        </div>
      </aside>

      <section className="library-main" aria-label="Biblioteca de canciones">
        <div className="library-inner">
          <p className="breadcrumb">
            <span className="breadcrumb__root">LIBRARY</span> / {browseLabel}
          </p>
          <h1 className="sr-only">Biblioteca de canciones</h1>
          <p className="library-title only-mobile" aria-hidden="true">
            Biblioteca
          </p>

          <div className="toolbar">
            <div className="searchbox">
              <Icon name="search" size={20} />
              <label className="sr-only" htmlFor={`${uid}-search`}>
                Buscar canciones, artistas o géneros
              </label>
              <input
                id={`${uid}-search`}
                type="search"
                value={q}
                onChange={(e) => updateParams({ q: e.target.value, browse: null })}
                placeholder="Buscar canciones, artistas o géneros…"
                autoComplete="off"
              />
            </div>
            <button
              type="button"
              className="chip-sloop"
              onClick={clearFilters}
              title="Limpiar filtros y búsqueda"
              aria-label=".sloopsong, limpiar filtros y búsqueda"
            >
              <span>.sloopsong</span>
              <Icon name="xmark" size={14} />
            </button>
            <button
              type="button"
              className="btn btn--outline btn--sm filters-toggle"
              onClick={() => setSheetOpen(true)}
            >
              <Icon name="funnel" size={16} /> FILTROS
            </button>
            <div className="toolbar__sort only-desktop">
              <label className="sr-only" htmlFor={`${uid}-sort`}>
                Ordenar
              </label>
              <select
                id={`${uid}-sort`}
                value={sort}
                onChange={(e) =>
                  updateParams({ sort: e.target.value, browse: e.target.value === 'newest' ? 'newest' : null })
                }
              >
                <option value="popular">Ordenar: Populares</option>
                <option value="newest">Ordenar: Recientes</option>
              </select>
            </div>
            <div className="viewtoggle" role="group" aria-label="Vista">
              <button
                type="button"
                className={`icon-btn ${view === 'list' ? 'is-active' : ''}`}
                aria-pressed={view === 'list'}
                aria-label="Vista de lista"
                onClick={() => updateParams({ view: 'list' })}
              >
                <Icon name="menu" size={18} />
              </button>
              <button
                type="button"
                className={`icon-btn ${view === 'grid' ? 'is-active' : ''}`}
                aria-pressed={view === 'grid'}
                aria-label="Vista de cuadrícula"
                onClick={() => updateParams({ view: null })}
              >
                <Icon name="grid_2x2" size={18} />
              </button>
            </div>
          </div>

          {hasActiveFilters && (
            <p className="library-count only-mobile">
              {data
                ? `${preview ? displayed.length : data.total} ${(preview ? displayed.length : data.total) === 1 ? 'canción' : 'canciones'}`
                : 'Cargando…'}
            </p>
          )}

          {loading ? (
            view === 'grid' ? (
              <div className="song-grid" aria-label="Cargando canciones">
                {Array.from({ length: 12 }).map((_, i) => (
                  <CardSkeleton key={i} />
                ))}
              </div>
            ) : (
              <div className="srow-list" aria-label="Cargando canciones">
                {Array.from({ length: 8 }).map((_, i) => (
                  <Skeleton key={i} className="skeleton--row" />
                ))}
              </div>
            )
          ) : error ? (
            <ErrorPanel
              message={`No se pudieron cargar las canciones: ${error}`}
              onRetry={() => setRefreshFlag((n) => n + 1)}
            />
          ) : displayed.length === 0 ? (
            <EmptyPanel
              icon="search"
              title="Aún no hay canciones con estos filtros."
              text="Prueba con otro término o quita algún filtro."
            >
              <button type="button" className="btn btn--primary" onClick={clearFilters}>
                Limpiar filtros
              </button>
            </EmptyPanel>
          ) : view === 'grid' ? (
            <div className="song-grid">
              {displayed.map((song) => (
                <SongCard key={song.id} song={song} queue={displayed} />
              ))}
            </div>
          ) : (
            <div className="srow-list">
              {displayed.map((song) => (
                <SongRow key={song.id} song={song} queue={displayed} />
              ))}
            </div>
          )}

          {data && !loading && !error && data.total > data.items.length && (
            <div className="loadmore">
              <button type="button" className="btn btn--outline" onClick={() => void loadMore()} disabled={loadingMore}>
                {loadingMore ? 'Cargando…' : 'Cargar más'}
              </button>
            </div>
          )}
        </div>
      </section>

      <Modal open={sheetOpen} onClose={() => setSheetOpen(false)} title="Filtros" className="modal--sheet">
        {renderFilters('sheet')}
        <div className="modal__actions">
          <button type="button" className="btn btn--outline" onClick={clearFilters}>
            Limpiar
          </button>
          <button type="button" className="btn btn--primary" onClick={() => setSheetOpen(false)}>
            Ver resultados
          </button>
        </div>
      </Modal>
    </div>
  );
}
