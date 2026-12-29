'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import type { LibraryFacets, ListInfo, SongListResult } from '@/lib/types';
import {
  buildLibraryQuery,
  DEFAULT_LIBRARY_PARAMS,
  type LibraryViewParams,
} from '@/lib/library-params';
import Modal from './Modal';
import SongCard from './SongCard';
import SongRow from './SongRow';
import { CardSkeleton, EmptyPanel, Icon, Skeleton } from './ui';

interface Props {
  initialParams: LibraryViewParams;
  initialData: SongListResult;
  facets: LibraryFacets;
  lists: ListInfo[];
}

export default function LibraryBrowser({ initialParams, initialData, facets, lists }: Props) {
  const router = useRouter();
  const uid = useId();
  const [sheetOpen, setSheetOpen] = useState(false);
  const [p, setP] = useState<LibraryViewParams>(initialParams);
  const lastNavRef = useRef(buildLibraryQuery(initialParams));
  const lastQueryQ = useRef(initialParams.q);
  const [pending, setPending] = useState(false);
  const initialKey = buildLibraryQuery(initialParams);

  // Sincroniza el estado local cuando el servidor entrega nuevos searchParams.
  useEffect(() => {
    setP(initialParams);
    lastNavRef.current = initialKey;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialKey]);

  // Navegación SPA con debounce de 250 ms para el texto de búsqueda.
  useEffect(() => {
    const delay = p.q !== (lastQueryQ.current ?? '') ? 250 : 0;
    const timer = window.setTimeout(() => {
      lastQueryQ.current = p.q;
      const qs = buildLibraryQuery(p);
      if (qs === lastNavRef.current) return;
      lastNavRef.current = qs;
      setPending(true);
      router.replace(qs ? `/library?${qs}` : '/library', { scroll: false });
    }, delay);
    return () => window.clearTimeout(timer);
  }, [p, router]);

  // Al terminar la navegación (cambian los datos), quita el estado de carga.
  useEffect(() => {
    setPending(false);
  }, [initialData]);

  const patch = useCallback((next: Partial<LibraryViewParams>) => {
    setP((prev) => ({ ...prev, ...next }));
  }, []);

  const clearFilters = useCallback(() => {
    setP((prev) => ({ ...DEFAULT_LIBRARY_PARAMS, view: prev.view }));
  }, []);

  const { q, genre, bpmMin, bpmMax, firmware, preview, sort, browse, view } = p;
  const data = initialData;
  const displayed = data.items;
  const genres = data.genres.length > 0 ? data.genres : facets.genres;
  const firmwares = data.firmwares.length > 0 ? data.firmwares : facets.firmwares;
  const browseLabel = browse === 'trending' ? 'TRENDING' : browse === 'newest' ? 'NEW RELEASES' : 'ALL SONGS';
  const hasActiveFilters = Boolean(q || genre || bpmMin || bpmMax || firmware || preview);
  const countLabel = `${data.total} ${data.total === 1 ? 'canción' : 'canciones'}`;

  const renderFilters = (prefix: string) => (
    <div className="filters">
      <div className="side-block">
        <h2 className="side-title">BROWSE</h2>
        <nav className="side-links" aria-label="Navegar biblioteca">
          <Link
            href="/library"
            className={`side-link ${browse === 'all' ? 'is-active' : ''}`}
            aria-current={browse === 'all' ? 'page' : undefined}
          >
            <Icon name="disc" size={16} /> All Songs
          </Link>
          <Link
            href="/library?browse=trending&sort=popular"
            className={`side-link ${browse === 'trending' ? 'is-active' : ''}`}
            aria-current={browse === 'trending' ? 'page' : undefined}
          >
            <Icon name="star" size={16} /> Trending
          </Link>
          <Link
            href="/library?browse=newest&sort=newest"
            className={`side-link ${browse === 'newest' ? 'is-active' : ''}`}
            aria-current={browse === 'newest' ? 'page' : undefined}
          >
            <Icon name="clock" size={16} /> New Releases
          </Link>
        </nav>
        {lists.length > 0 && (
          <>
            <h2 className="side-title side-title--spaced">LISTAS PÚBLICAS</h2>
            <nav className="side-links" aria-label="Listas públicas">
              {lists.map((list) => (
                <Link key={list.id} href={`/library/lists/${list.id}`} className="side-link side-link--list">
                  <Icon name="folder" size={16} />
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
            onChange={(e) => patch({ genre: e.target.value, browse: 'all' })}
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
              onChange={(e) => patch({ bpmMin: e.target.value, browse: 'all' })}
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
              onChange={(e) => patch({ bpmMax: e.target.value, browse: 'all' })}
              aria-label="BPM máximo"
            />
          </div>
        </div>
        <div className="field field--compact">
          <label htmlFor={`${prefix}-fw`}>Firmware</label>
          <select
            id={`${prefix}-fw`}
            value={firmware}
            onChange={(e) => patch({ firmware: e.target.value, browse: 'all' })}
          >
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
            onChange={(e) => patch({ preview: e.target.checked, browse: 'all' })}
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
          <span>{pending ? 'Cargando…' : countLabel}</span>
        </div>
      </aside>

      <section className="library-main" aria-label="Biblioteca de canciones">
        <div className="library-inner" aria-busy={pending}>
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
                onChange={(e) => patch({ q: e.target.value, browse: 'all' })}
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
            <button type="button" className="btn btn--outline btn--sm filters-toggle" onClick={() => setSheetOpen(true)}>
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
                  patch({
                    sort: e.target.value === 'newest' ? 'newest' : 'popular',
                    browse: e.target.value === 'newest' ? 'newest' : 'all',
                  })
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
                onClick={() => patch({ view: 'list' })}
              >
                <Icon name="menu" size={18} />
              </button>
              <button
                type="button"
                className={`icon-btn ${view === 'grid' ? 'is-active' : ''}`}
                aria-pressed={view === 'grid'}
                aria-label="Vista de cuadrícula"
                onClick={() => patch({ view: 'grid' })}
              >
                <Icon name="grid_2x2" size={18} />
              </button>
            </div>
          </div>

          {hasActiveFilters && (
            <p className="library-count only-mobile">{pending ? 'Cargando…' : countLabel}</p>
          )}

          {pending ? (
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
