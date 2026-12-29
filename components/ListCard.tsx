import Link from 'next/link';
import type { ListInfo } from '@/lib/types';
import { Icon } from './ui';

export default function ListCard({ list }: { list: ListInfo }) {
  const slots = [0, 1, 2, 3];
  return (
    <article className="listcard">
      <Link href={`/library/lists/${list.id}`} className="listcard__link">
        <div className="listcard__collage" aria-hidden="true">
          {slots.map((i) => {
            const cover = list.covers[i];
            return cover ? <img key={i} src={cover} alt="" loading="lazy" /> : <span key={i} className="listcard__empty" />;
          })}
        </div>
        <div className="listcard__body">
          <h3 className="listcard__name">
            {list.name}
            {list.isPublic && (
              <span className="badge badge--public listcard__badge">
                <Icon name="lock_open" size={12} /> Pública
              </span>
            )}
          </h3>
          <p className="listcard__meta">
            {list.songCount} {list.songCount === 1 ? 'canción' : 'canciones'}
            {!list.isPublic ? ' · Privada' : ''}
          </p>
          {list.description && <p className="listcard__desc">{list.description}</p>}
        </div>
      </Link>
    </article>
  );
}
