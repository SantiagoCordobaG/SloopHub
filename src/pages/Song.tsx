import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ApiError,
  errorMessage,
  songsApi,
  usersApi,
  type SongDetailResponse,
} from '../api';
import AddToList from '../components/AddToList';
import ConfirmDialog from '../components/ConfirmDialog';
import LibrarySidebar from '../components/LibrarySidebar';
import { Avatar, EmptyPanel, ErrorPanel, HeartIcon, Icon, SectionTitle, Skeleton } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { usePlayer } from '../context/PlayerContext';
import { useToast } from '../context/ToastContext';
import { formatCount, formatTime, genreColor, SECTION_COLORS, TRACK_COLORS } from '../format';
import { useLike } from '../hooks/useLike';

export default function Song() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user, openAuth } = useAuth();
  const { toast } = useToast();
  const {
    current,
    playing,
    time,
    duration,
    volume,
    muted,
    playSong,
    seek,
    setVolume,
    toggleMute,
  } = usePlayer();

  const [data, setData] = useState<SongDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [refreshFlag, setRefreshFlag] = useState(0);
  const [creatorTotal, setCreatorTotal] = useState<number | null>(null);
  const [creatorSongs, setCreatorSongs] = useState<number | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const song = data?.song ?? null;
  const related = data?.related ?? [];

  const load = useCallback(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    setNotFound(false);
    songsApi
      .get(id ?? '')
      .then((res) => {
        if (cancelled) return;
        setData(res);
        setCreatorTotal(null);
        setCreatorSongs(null);
        usersApi
          .get(res.song.creator.username)
          .then((profile) => {
            if (cancelled) return;
            setCreatorTotal(profile.user.totalLikes);
            setCreatorSongs(profile.user.songCount);
          })
          .catch(() => {
            if (!cancelled) {
              setCreatorTotal(res.song.likes);
              setCreatorSongs(1);
            }
          });
      })
      .catch((err) => {
        if (cancelled) return;
        if (err instanceof ApiError && err.status === 404) {
          setNotFound(true);
          setData(null);
        } else {
          setError(errorMessage(err));
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [id]);

  useEffect(() => load(), [load, refreshFlag]);

  useEffect(() => {
    if (!song) return;
    const prev = document.title;
    document.title = `${song.title} — SloopHub`;
    return () => {
      document.title = prev;
    };
  }, [song]);

  const like = useLike(
    song ?? { id: 0, likes: 0, liked: false },
    (delta) => setCreatorTotal((t) => (t === null ? t : Math.max(0, t + delta))),
  );

  const queue = useMemo(() => (song ? [song, ...related] : []), [song, related]);

  if (loading) {
    return (
      <div className="page page--song">
        <Skeleton className="skeleton--crumb" />
        <div className="song-grid">
          <div>
            <Skeleton className="skeleton--cover-lg" />
            <Skeleton className="skeleton--row" />
          </div>
          <div>
            <Skeleton className="skeleton--title" />
            <Skeleton className="skeleton--line" />
            <Skeleton className="skeleton--hero" />
          </div>
          <div>
            <Skeleton className="skeleton--hero" />
          </div>
        </div>
      </div>
    );
  }

  if (notFound) {
    return (
      <div className="page">
        <EmptyPanel icon="search" title="Canción no encontrada" text="Puede que se haya eliminado o que el enlace no sea correcto.">
          <Link to="/library" className="btn btn--primary">
            Volver a la biblioteca
          </Link>
        </EmptyPanel>
      </div>
    );
  }

  if (error || !song) {
    return (
      <div className="page">
        <ErrorPanel
          message={`No se pudo cargar la canción: ${error ?? 'respuesta vacía'}`}
          onRetry={() => setRefreshFlag((n) => n + 1)}
        />
      </div>
    );
  }

  const isCurrent = current?.id === song.id;
  const isPlaying = isCurrent && playing;
  const dur = isCurrent && duration ? duration : song.durationSec;
  const curTime = isCurrent ? time : 0;
  const sectionLabel = song.sections.length > 0 ? `(${song.sections.map((s) => s.name[0] ?? '').join('–')})` : '';

  const onDelete = async () => {
    setDeleting(true);
    try {
      await songsApi.remove(song.id);
      toast(`«${song.title}» eliminada.`, 'success');
      navigate('/library');
    } catch (err) {
      toast(errorMessage(err), 'error');
      setDeleting(false);
      setConfirmOpen(false);
    }
  };

  return (
    <div className="song-shell">
      <LibrarySidebar />
      <div className="page page--song">
      <p className="breadcrumb">
        <Link to="/library" className="breadcrumb__root">
          LIBRARY
        </Link>{' '}
        / <span className="breadcrumb__current">{song.title.toUpperCase()}</span>
      </p>

      <div className="song-grid">
        <div className="song-left">
          <div className="song-cover">
            <img src={song.coverUrl} alt={`Portada de ${song.title}`} />
          </div>
          <Link to={`/u/${song.creator.username}`} className="creator-box">
            <span className="creator-box__top">
              <Avatar seed={song.creator.avatarSeed} size={44} />
              <span className="creator-box__text">
                <span className="creator-box__name">{song.creator.displayName}</span>
                <span className="creator-box__user">@{song.creator.username}</span>
              </span>
              <Icon name="caret_right" size={16} />
            </span>
            <span className="creator-box__stats">
              <span>{creatorTotal === null ? '…' : `${formatCount(creatorTotal)} likes recibidos`}</span>
              <span>{creatorSongs === null ? '' : `${creatorSongs} ${creatorSongs === 1 ? 'canción' : 'canciones'}`}</span>
            </span>
          </Link>
        </div>

        <div className="song-center">
          <div className="song-head">
            <div className="song-head__text">
              <h1 className="song-title">{song.title}</h1>
              <p className="song-by">
                por{' '}
                <Link to={`/u/${song.creator.username}`}>{song.creator.displayName}</Link>
              </p>
            </div>
            <div className="song-fmt">
              <span className="fmt-badge">.sloopsong</span>
              <span className="fmt-version">
                {song.firmware} <span aria-label="verificado">✓</span>
              </span>
            </div>
          </div>

          <div className="song-player">
            <button
              type="button"
              className={`playbtn playbtn--lg ${isCurrent ? 'is-current' : ''}`}
              disabled={!song.hasAudio}
              onClick={() => playSong(song, queue)}
              aria-label={isPlaying ? `Pausar ${song.title}` : `Reproducir ${song.title}`}
              aria-pressed={isPlaying}
              aria-describedby={!song.hasAudio ? 'song-no-audio' : undefined}
            >
              <Icon name={isPlaying ? 'pause_fill' : 'play_fill'} size={26} />
            </button>
            <div className="song-player__main">
              <div className="song-player__times">
                <span>{formatTime(curTime)}</span> / <span>{formatTime(dur)}</span>
              </div>
              <input
                type="range"
                className="range range--progress"
                min={0}
                max={Math.max(dur, 0.1)}
                step={0.1}
                value={Math.min(curTime, dur || 0)}
                disabled={!song.hasAudio}
                onChange={(e) => {
                  if (!isCurrent) return;
                  seek(Number(e.target.value));
                }}
                aria-label="Progreso de reproducción"
                aria-valuetext={`${formatTime(curTime)} de ${formatTime(dur)}`}
              />
            </div>
            <div className="song-player__vol">
              <button
                type="button"
                className="icon-btn"
                onClick={toggleMute}
                aria-label={muted ? 'Activar sonido' : 'Silenciar'}
                aria-pressed={muted}
              >
                <Icon name={muted ? 'speaker_mute' : 'speaker_wave_2'} size={20} />
              </button>
              <input
                type="range"
                className="range range--volume"
                min={0}
                max={1}
                step={0.01}
                value={muted ? 0 : volume}
                onChange={(e) => setVolume(Number(e.target.value))}
                aria-label="Volumen"
              />
            </div>
          </div>
          {!song.hasAudio && (
            <p id="song-no-audio" className="song-noaudio">
              <Icon name="info" size={14} /> Esta canción no tiene vista previa de audio; puedes descargar el archivo
              .sloopsong.
            </p>
          )}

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
                    <span
                      className="section-pill__letter"
                      style={{ background: SECTION_COLORS[i % 4] }}
                    >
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
                  const color = TRACK_COLORS[track.color] ?? (track.color.startsWith('#') ? track.color : undefined) ?? 'var(--accent)';
                  return (
                    <div key={`${track.name}-${i}`} className="track" style={{ ['--track-color' as string]: color }}>
                      <span className="track__num" style={{ background: color }}>
                        {i + 1}
                      </span>
                      <span className="track__name" title={track.name}>
                        {track.name.toUpperCase()}
                      </span>
                      <div className="track__steps" role="img" aria-label={`Patrón de ${track.name}: ${track.length} pasos`}>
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
            <p className="muted small">Vista previa web aproximada del patrón; no es el sonido del FM-1.</p>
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
            <button
              type="button"
              className={`btn btn--outline btn--block likebtn--large ${like.liked ? 'is-liked' : ''}`}
              onClick={() => void like.toggle()}
              aria-pressed={like.liked}
            >
              <HeartIcon filled={like.liked} size={18} />
              {like.liked ? 'TE GUSTA' : 'ME GUSTA'} ({formatCount(like.likes)})
            </button>
            <button
              type="button"
              className="btn btn--outline btn--block"
              onClick={() => {
                if (!user) {
                  toast('Entra para guardar canciones en listas.', 'info');
                  openAuth('login');
                  return;
                }
                setAddOpen(true);
              }}
            >
              <Icon name="plus" size={18} /> AÑADIR A LISTA
            </button>
            {song.isOwner && (
              <button
                type="button"
                className="btn btn--danger-outline btn--block"
                onClick={() => setConfirmOpen(true)}
              >
                <Icon name="trash" size={18} /> ELIMINAR CANCIÓN
              </button>
            )}
          </div>
        </aside>
      </div>

      {related.length > 0 && (
        <section className="related" aria-labelledby="related-title">
          <SectionTitle title="Relacionadas" id="related-title" />
          <div className="related-grid">
            {related.slice(0, 4).map((rs) => (
              <Link key={rs.id} to={`/song/${rs.id}`} className="related-card">
                <img src={rs.coverUrl} alt={`Portada de ${rs.title}`} loading="lazy" />
                <span className="related-card__title">{rs.title}</span>
                <span className="related-card__meta">{rs.bpm} BPM</span>
              </Link>
            ))}
          </div>
        </section>
      )}

      <AddToList open={addOpen} songId={song.id} songTitle={song.title} onClose={() => setAddOpen(false)} />
      <ConfirmDialog
        open={confirmOpen}
        title="Eliminar canción"
        message={`¿Seguro que quieres eliminar «${song.title}»? Se borrarán también sus likes, su audio y su archivo .sloopsong. Esta acción no se puede deshacer.`}
        confirmLabel="Eliminar canción"
        busy={deleting}
        onConfirm={() => void onDelete()}
        onCancel={() => setConfirmOpen(false)}
      />
      </div>
    </div>
  );
}
