import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import SloopPlayer from '@/components/SloopPlayer';
import SongSidebar from '@/components/SongSidebar';
import { Avatar, HeartIcon, Icon, SectionTitle } from '@/components/ui';
import { formatCount, formatTime, genreColor, SECTION_COLORS, TRACK_COLORS } from '@/lib/format';
import { getCachedListSongs, getCachedPublicLists, getCachedSongBySlug } from '@/lib/cached-queries';

export const revalidate = 300;

/** ISR on-demand: sin rutas conocidas en build (no consulta la BD). */
export async function generateStaticParams() {
  return [];
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const result = await getCachedSongBySlug(slug);
  if (!result) return { title: 'Canción no encontrada' };
  const { song } = result;
  return {
    title: `${song.title} · ${song.creator.displayName}`,
    description:
      song.description ||
      `${song.title}, de ${song.creator.displayName}: ${song.genre} a ${song.bpm} BPM en SloopHub.`,
  };
}

export default async function SongPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const result = await getCachedSongBySlug(slug);
  if (!result) notFound();
  const { song, related } = result;
  const [sidebar, publicLists] = await Promise.all([getCachedListSongs({ limit: 1 }), getCachedPublicLists()]);
  const sectionLabel =
    song.sections.length > 0 ? `(${song.sections.map((s) => s.name[0] ?? '').join('–')})` : '';

  return (
    <div className="song-shell">
      <SongSidebar
        genres={sidebar.genres}
        firmwares={sidebar.firmwares}
        lists={publicLists}
        total={sidebar.total}
      />
      <div className="page page--song">
        <p className="breadcrumb">
          <Link href="/library" className="breadcrumb__root">
            LIBRARY
          </Link>{' '}
          / <span className="breadcrumb__current">{song.title.toUpperCase()}</span>
        </p>

        <div className="song-grid">
          <div className="song-left">
            <div className="song-cover">
              <img src={song.coverUrl ?? ''} alt={`Portada de ${song.title}`} />
            </div>
            <Link href={`/u/${song.creator.username}`} className="creator-box">
              <span className="creator-box__top">
                <Avatar seed={song.creator.avatarSeed} size={44} />
                <span className="creator-box__text">
                  <span className="creator-box__name">{song.creator.displayName}</span>
                  <span className="creator-box__user">@{song.creator.username}</span>
                </span>
                <Icon name="caret_right" size={16} />
              </span>
              <span className="creator-box__stats">
                <span>{formatCount(song.creatorTotalLikes)} likes recibidos</span>
                <span>
                  {song.creatorSongCount} {song.creatorSongCount === 1 ? 'canción' : 'canciones'}
                </span>
              </span>
            </Link>
          </div>

          <div className="song-center">
            <div className="song-head">
              <div className="song-head__text">
                <h1 className="song-title">{song.title}</h1>
                <p className="song-by">
                  por <Link href={`/u/${song.creator.username}`}>{song.creator.displayName}</Link>
                </p>
              </div>
              <div className="song-fmt">
                <span className="fmt-badge">.sloopsong</span>
                <span className="fmt-version">
                  {song.firmware} <span aria-label="verificado">✓</span>
                </span>
              </div>
            </div>

            <SloopPlayer song={song} />

            <section className="song-block" aria-labelledby="song-sections-title">
              <h2 className="song-block__title" id="song-sections-title">
                SECCIONES {sectionLabel}
              </h2>
              {song.sections.length === 0 ? (
                <p className="muted">Sin secciones definidas.</p>
              ) : (
                <ul className="section-pills">
                  {song.sections.map((sec, i) => (
                    <li key={`${sec.name}-${i}`} className="section-pill">
                      <span className="section-pill__letter" style={{ background: SECTION_COLORS[i % 4] }}>
                        {sec.name}
                      </span>
                      <span className="section-pill__bars">{sec.bars} compases</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="song-block" aria-labelledby="song-tracks-title">
              <h2 className="song-block__title" id="song-tracks-title">
                PISTAS ({song.tracks.length})
              </h2>
              {song.tracks.length === 0 ? (
                <p className="muted">Sin pistas disponibles.</p>
              ) : (
                <div className="tracks">
                  {song.tracks.map((track, i) => {
                    const color =
                      TRACK_COLORS[track.color] ??
                      (track.color.startsWith('#') ? track.color : undefined) ??
                      'var(--accent)';
                    return (
                      <div key={`${track.name}-${i}`} className="track" style={{ ['--track-color' as string]: color }}>
                        <span className="track__num" style={{ background: color }}>
                          {i + 1}
                        </span>
                        <span className="track__name" title={track.name}>
                          {track.name.toUpperCase()}
                        </span>
                        <div
                          className="track__steps"
                          role="img"
                          aria-label={`Patrón de ${track.name}: ${track.length} pasos`}
                        >
                          {track.steps.map((intensity, si) => {
                            const level = Math.max(0, Math.min(3, intensity));
                            return (
                              <span
                                key={si}
                                className={`step step--${level}`}
                                style={{ ['--step-color' as string]: color }}
                              />
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
              <p className="muted small">
                Resumen guardado al subir; el detalle y el audio real están en el reproductor nativo.
              </p>
            </section>

            {(song.description || song.tags.length > 0) && (
              <section className="song-block" aria-labelledby="song-desc-title">
                <h2 className="song-block__title" id="song-desc-title">
                  DESCRIPCIÓN
                </h2>
                {song.description && <p className="song-desc">{song.description}</p>}
                {song.tags.length > 0 && (
                  <ul className="taglist" aria-label="Etiquetas">
                    {song.tags.map((tag) => (
                      <li key={tag}>#{tag}</li>
                    ))}
                  </ul>
                )}
              </section>
            )}
          </div>

          <aside className="song-right" aria-label="Información y acciones">
            <div className="info-box">
              <h2 className="info-box__title">INFO</h2>
              <dl className="info-rows">
                <div>
                  <dt>Género</dt>
                  <dd>
                    <span className="genre-dot" style={{ background: genreColor(song.genre) }} aria-hidden="true" />
                    {song.genre}
                  </dd>
                </div>
                <div>
                  <dt>BPM</dt>
                  <dd>{song.bpm}</dd>
                </div>
                <div>
                  <dt>Tonalidad</dt>
                  <dd>{song.key}</dd>
                </div>
                <div>
                  <dt>Duración</dt>
                  <dd>{formatTime(song.durationSec)}</dd>
                </div>
                <div>
                  <dt>Firmware</dt>
                  <dd>{song.firmware}</dd>
                </div>
                <div>
                  <dt>Secciones</dt>
                  <dd>{song.sections.length > 0 ? song.sections.map((s) => s.name).join('–') : '—'}</dd>
                </div>
              </dl>
            </div>

            <div className="song-actions">
              <a className="btn btn--accent-outline btn--block" href={song.downloadUrl} download>
                <Icon name="download" size={18} /> DESCARGAR (.sloopsong)
              </a>
              <div
                className="btn btn--outline btn--block likebtn--large likebtn--static"
                role="status"
                aria-label={`${formatCount(song.likes)} me gusta`}
              >
                <HeartIcon size={18} />
                <span>ME GUSTA ({formatCount(song.likes)})</span>
              </div>
              <p className="readonly-note">
                <strong>Subida disponible con cuenta.</strong> Ya puedes publicar tus canciones desde{' '}
                <Link href="/upload">Subir canción</Link>. Los me gusta y las listas personales llegarán en la
                siguiente fase.
              </p>
              {song.publicLists.length > 0 && (
                <div className="public-lists-chips">
                  <span className="public-lists-chips__label">Aparece en</span>
                  {song.publicLists.map((list) => (
                    <Link key={list.id} href={`/library/lists/${list.id}`}>
                      <Icon name="folder" size={14} /> {list.name}
                    </Link>
                  ))}
                </div>
              )}
            </div>
          </aside>
        </div>

        {related.length > 0 && (
          <section className="related" aria-labelledby="related-title">
            <SectionTitle title="Relacionadas" id="related-title" />
            <div className="related-grid">
              {related.slice(0, 4).map((rs) => (
                <Link key={rs.id} href={`/song/${rs.slug}`} className="related-card">
                  <img src={rs.coverUrl ?? ''} alt={`Portada de ${rs.title}`} loading="lazy" />
                  <span className="related-card__title">{rs.title}</span>
                  <span className="related-card__meta">{rs.bpm} BPM</span>
                </Link>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
