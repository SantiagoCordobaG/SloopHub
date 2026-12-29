import { useEffect, useId, useMemo, useRef, useState, type DragEvent, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, errorMessage, GENRES, type SongDetail } from '../api';
import { Icon, Logo } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { genreColor } from '../format';

function parseTags(raw: string): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const part of raw.split(',')) {
    const tag = part.trim().replace(/^#/, '');
    if (!tag) continue;
    const key = tag.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(tag);
    }
  }
  return out;
}

export default function Upload() {
  const { user, loading, openAuth } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const uid = useId();

  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState('');
  const [genre, setGenre] = useState<string>('');
  const [description, setDescription] = useState('');
  const [tagsRaw, setTagsRaw] = useState('');
  const [cover, setCover] = useState<File | null>(null);
  const [audio, setAudio] = useState<File | null>(null);
  const [coverPreview, setCoverPreview] = useState<string | null>(null);
  const [audioPreview, setAudioPreview] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!cover) {
      setCoverPreview(null);
      return;
    }
    const url = URL.createObjectURL(cover);
    setCoverPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [cover]);

  useEffect(() => {
    if (!audio) {
      setAudioPreview(null);
      return;
    }
    const url = URL.createObjectURL(audio);
    setAudioPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [audio]);

  const tags = useMemo(() => parseTags(tagsRaw), [tagsRaw]);

  if (loading) {
    return (
      <div className="page page--upload">
        <h1 className="page-title">Subir canción</h1>
        <p className="muted">Comprobando sesión…</p>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="page page--upload">
        <h1 className="page-title">Subir canción</h1>
        <div className="access-cta">
          <Logo />
          <p className="access-cta__text">
            Entra con tu cuenta para publicar tu archivo <code>.sloopsong</code> en la biblioteca de la comunidad.
          </p>
          <button type="button" className="btn btn--primary" onClick={() => openAuth('login')}>
            ENTRAR PARA SUBIR
          </button>
        </div>
      </div>
    );
  }

  const onDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragOver(false);
    const dropped = event.dataTransfer.files[0];
    if (dropped) {
      setFile(dropped);
      setError(null);
      if (!title) setTitle(dropped.name.replace(/\.sloopsong$/i, ''));
    }
  };

  const validate = (): string | null => {
    if (!file) return 'Selecciona un archivo .sloopsong.';
    if (!file.name.toLowerCase().endsWith('.sloopsong')) return 'El archivo debe tener la extensión .sloopsong.';
    const t = title.trim();
    if (t.length < 2 || t.length > 80) return 'El título debe tener entre 2 y 80 caracteres.';
    if (!GENRES.includes(genre as (typeof GENRES)[number])) return 'Elige un género de la lista.';
    if (description.length > 500) return 'La descripción no puede superar los 500 caracteres.';
    if (tags.length > 6) return 'Se admiten como máximo 6 etiquetas.';
    if (tags.some((tag) => tag.length > 24)) return 'Cada etiqueta puede tener como máximo 24 caracteres.';
    if (cover && !['image/jpeg', 'image/png', 'image/webp'].includes(cover.type)) {
      return 'La portada debe ser JPEG, PNG o WebP.';
    }
    return null;
  };

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    const problem = validate();
    if (problem) {
      setError(problem);
      return;
    }
    if (!file) return;
    const fd = new FormData();
    fd.append('file', file);
    fd.append('title', title.trim());
    fd.append('genre', genre);
    fd.append('description', description.trim());
    if (tags.length > 0) fd.append('tags', tags.join(','));
    if (cover) fd.append('cover', cover);
    if (audio) fd.append('audio', audio);
    setSubmitting(true);
    try {
      const res = await api<{ song: SongDetail }>('/api/songs', { method: 'POST', body: fd });
      toast(`«${res.song.title}» publicada en la biblioteca.`, 'success');
      navigate(`/song/${res.song.id}`);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="page page--upload">
      <p className="breadcrumb">
        <span className="breadcrumb__root">UPLOAD</span> / NUEVA CANCIÓN
      </p>
      <h1 className="page-title">Subir canción</h1>
      <p className="page-lead">
        Publica un proyecto <code>.sloopsong</code> compatible con FM-1. SloopHub extrae BPM, pistas, secciones y
        patrón directamente del archivo.
      </p>

      <div className="upload-grid">
        <form className="panel form upload-form" onSubmit={onSubmit} noValidate>
          <div className="field">
            <span className="field__label">Archivo .sloopsong (obligatorio)</span>
            <div
              className={`dropzone ${dragOver ? 'is-over' : ''} ${file ? 'has-file' : ''}`}
              onDragOver={(e) => {
                e.preventDefault();
                setDragOver(true);
              }}
              onDragLeave={() => setDragOver(false)}
              onDrop={onDrop}
            >
              <Icon name="upload" size={28} />
              {file ? (
                <>
                  <p className="dropzone__file">{file.name}</p>
                  <p className="dropzone__meta">{Math.max(1, Math.round(file.size / 1024))} KB · listo para validar</p>
                </>
              ) : (
                <>
                  <p className="dropzone__title">Arrastra tu archivo aquí o elígelo</p>
                  <p className="dropzone__meta">Máximo 6 MB · formato FUN6 (SLOOP 2.6 o superior)</p>
                </>
              )}
              <button
                type="button"
                className="btn btn--outline btn--sm"
                onClick={() => fileInputRef.current?.click()}
              >
                {file ? 'CAMBIAR ARCHIVO' : 'ELEGIR ARCHIVO'}
              </button>
              <label className="sr-only" htmlFor={`${uid}-file`}>
                Archivo .sloopsong
              </label>
              <input
                ref={fileInputRef}
                id={`${uid}-file`}
                className="sr-only"
                type="file"
                accept=".sloopsong"
                onChange={(e) => {
                  const f = e.target.files?.[0] ?? null;
                  setFile(f);
                  setError(null);
                  if (f && !title) setTitle(f.name.replace(/\.sloopsong$/i, ''));
                }}
              />
            </div>
          </div>

          <div className="form-row">
            <div className="field">
              <label htmlFor={`${uid}-title`}>Título</label>
              <input
                id={`${uid}-title`}
                type="text"
                value={title}
                maxLength={80}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Entre 2 y 80 caracteres"
              />
            </div>
            <div className="field">
              <label htmlFor={`${uid}-genre`}>Género</label>
              <select id={`${uid}-genre`} value={genre} onChange={(e) => setGenre(e.target.value)}>
                <option value="">Elige un género…</option>
                {GENRES.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="field">
            <label htmlFor={`${uid}-desc`}>Descripción</label>
            <textarea
              id={`${uid}-desc`}
              rows={4}
              maxLength={500}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Cuenta cómo hiciste la canción (opcional, máx. 500 caracteres)"
            />
            <p className="field__hint">{description.length}/500</p>
          </div>

          <div className="field">
            <label htmlFor={`${uid}-tags`}>Etiquetas</label>
            <input
              id={`${uid}-tags`}
              type="text"
              value={tagsRaw}
              onChange={(e) => setTagsRaw(e.target.value)}
              placeholder="techno, analógico, nocturna"
              aria-describedby={`${uid}-tags-hint`}
            />
            <p className="field__hint" id={`${uid}-tags-hint`}>
              Separadas por comas, máximo 6. {tags.length > 0 && `(${tags.length}/6)`}
            </p>
            {tags.length > 0 && (
              <ul className="taglist">
                {tags.map((t) => (
                  <li key={t}>#{t}</li>
                ))}
              </ul>
            )}
          </div>

          <div className="form-row">
            <div className="field">
              <label htmlFor={`${uid}-cover`}>Portada (opcional)</label>
              <input
                id={`${uid}-cover`}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(e) => setCover(e.target.files?.[0] ?? null)}
              />
              <p className="field__hint">JPEG, PNG o WebP · máx. 3 MB. Si no eliges, se genera una.</p>
              {cover && (
                <div className="chosen-file">
                  <img src={coverPreview ?? ''} alt="Vista previa de la portada" />
                  <span>{cover.name}</span>
                  <button type="button" className="icon-btn" onClick={() => setCover(null)} aria-label="Quitar portada">
                    <Icon name="xmark" size={16} />
                  </button>
                </div>
              )}
            </div>
            <div className="field">
              <label htmlFor={`${uid}-audio`}>Audio de vista previa (opcional)</label>
              <input
                id={`${uid}-audio`}
                type="file"
                accept="audio/mpeg,audio/ogg,audio/wav,audio/mp4,.mp3,.ogg,.wav,.m4a"
                onChange={(e) => setAudio(e.target.files?.[0] ?? null)}
              />
              <p className="field__hint">MP3, OGG, WAV o M4A · máx. 15 MB.</p>
              {audio && (
                <div className="chosen-audio">
                  <span className="chosen-audio__name">{audio.name}</span>
                  <button type="button" className="icon-btn" onClick={() => setAudio(null)} aria-label="Quitar audio">
                    <Icon name="xmark" size={16} />
                  </button>
                  {audioPreview && <audio controls src={audioPreview} preload="metadata" />}
                </div>
              )}
            </div>
          </div>

          <p className="form-help">
            <Icon name="info" size={16} /> El navegador no reproduce <code>.sloopsong</code>. Adjunta un audio de vista
            previa si quieres que la canción se pueda escuchar en la web; sin él, se publica sin vista previa.
          </p>

          {error && (
            <div className="form-error form-error--panel" role="alert">
              <Icon name="warning" size={18} />
              <span>{error}</span>
            </div>
          )}

          <button type="submit" className="btn btn--primary btn--block btn--lg" disabled={submitting}>
            <Icon name="upload" size={18} /> {submitting ? 'PUBLICANDO…' : 'PUBLICAR CANCIÓN'}
          </button>
        </form>

        <aside className="panel upload-side" aria-label="Vista previa de la publicación">
          <h2 className="panel__title">VISTA PREVIA</h2>
          <div className="upload-preview-card">
            <div className="upload-preview-card__cover">
              {coverPreview ? (
                <img src={coverPreview} alt="Portada elegida" />
              ) : (
                <span className="upload-preview-card__placeholder">
                  <span>{title.trim() || 'Tu canción'}</span>
                  <small>Se generará una portada con el color del género</small>
                </span>
              )}
            </div>
            <h3 className="upload-preview-card__title">{title.trim() || 'Título de la canción'}</h3>
            <p className="upload-preview-card__meta">
              {genre || 'Género'} · {user.displayName}
            </p>
            {genre && (
              <span className="genre-chip genre-chip--static">
                <span className="genre-chip__dot" style={{ background: genreColor(genre) }} aria-hidden="true" />
                {genre}
              </span>
            )}
          </div>
          <ul className="upload-checks">
            <li>
              <Icon name="checkmark" size={14} /> Archivo .sloopsong FUN6 (SLOOP 2.6+)
            </li>
            <li>
              <Icon name="checkmark" size={14} /> BPM, tonalidad, pistas y secciones se leen del proyecto
            </li>
            <li>
              <Icon name="info" size={14} /> Vista previa web aproximada; no es el sonido del FM-1
            </li>
            <li>
              <Icon name="info" size={14} /> Se publica en tu perfil como @{user.username}
            </li>
          </ul>
        </aside>
      </div>
    </div>
  );
}
