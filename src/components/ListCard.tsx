import { Link } from 'react-router-dom';
import type { ListInfo } from '../api';
import { Icon } from './ui';

export default function ListCard({ list }: { list: ListInfo }) {
  const slots = [0, 1, 2, 3];
  return (
    <article className="listcard">
      <Link to={`/library/lists/${list.id}`} className="listcard__link">
        <div className="listcard__collage" aria-hidden="true">
          {slots.map((i) => {
            const cover = list.covers[i];
            return cover ? (
              <img key={i} src={cover} alt="" loading="lazy" />
            ) : (
              <span key={i} className="listcard__empty" />
            );
          })}
        </div>
        <div className="listcard__body">
          <h3 className="listcard__name">
            {list.name}
            {!list.isPublic && (
              <span className="listcard__lock" title="Lista privada">
                <Icon name="lock" size={14} />
                <span className="sr-only">Privada</span>
              </span>
            )}
          </h3>
          <p className="listcard__meta">
            {list.songCount} {list.songCount === 1 ? 'canción' : 'canciones'}
            {!list.isPublic ? ' · Privada' : ' · Pública'}
          </p>
          {list.description && <p className="listcard__desc">{list.description}</p>}
        </div>
      </Link>
    </article>
  );
}
