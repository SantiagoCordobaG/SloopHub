import Link from 'next/link';
import type { ListInfo } from '@/lib/types';
import { Icon } from './ui';

/**
 * Sidebar de escritorio (≥1200px) para la ficha de canción.
 * Los filtros envían por GET a /library; las listas enlazan solo a públicas.
 */
export default function SongSidebar({
  genres,
  firmwares,
  lists,
  total,
}: {
  genres: string[];
  firmwares: string[];
  lists: ListInfo[];
  total: number;
}) {
  return (
    <aside className="sidebar song-sidebar" aria-label="Explorar y filtrar la biblioteca">
      <div className="side-block">
        <h2 className="side-title">BROWSE</h2>
        <nav className="side-links" aria-label="Navegar biblioteca">
          <Link href="/library" className="side-link">
            <Icon name="disc" size={16} /> All Songs
          </Link>
          <Link href="/library?browse=trending&sort=popular" className="side-link">
            <Icon name="star" size={16} /> Trending
          </Link>
          <Link href="/library?browse=newest&sort=newest" className="side-link">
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

      <form className="side-block side-block--filters filters" action="/library" method="get">
        <h2 className="side-title">FILTERS</h2>
        <div className="field field--compact">
          <label htmlFor="side-genre">Genre</label>
          <select id="side-genre" name="genre" defaultValue="">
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
            <input type="number" inputMode="numeric" min={40} max={240} placeholder="Min" name="bpmMin" aria-label="BPM mínimo" />
            <span aria-hidden="true">–</span>
            <input type="number" inputMode="numeric" min={40} max={240} placeholder="Máx" name="bpmMax" aria-label="BPM máximo" />
          </div>
        </div>
        <div className="field field--compact">
          <label htmlFor="side-fw">Firmware</label>
          <select id="side-fw" name="firmware" defaultValue="">
            <option value="">Todos</option>
            {firmwares.map((fw) => (
              <option key={fw} value={fw}>
                {fw}
              </option>
            ))}
          </select>
        </div>
        <label className="checkrow checkrow--filter">
          <input type="checkbox" name="preview" value="1" />
          <span>Con vista previa</span>
        </label>
        <button type="submit" className="btn btn--outline btn--block btn--sm">
          <Icon name="funnel" size={14} /> Ver en biblioteca
        </button>
      </form>

      <div className="sidebar__foot">
        <Icon name="speaker_wave_2" size={16} />
        <span>{total === 1 ? '1 canción' : `${total} canciones`}</span>
      </div>
    </aside>
  );
}
