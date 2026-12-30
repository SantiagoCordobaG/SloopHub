'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useId, useMemo, useRef, useState, type DragEvent, type FormEvent } from 'react';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { GENRES } from '@/lib/types';
import { Icon } from './ui';

const MAX_SLOPSONG_BYTES = 6 * 1024 * 1024;
const MAX_COVER_BYTES = 3 * 1024 * 1024;
const MAX_AUDIO_BYTES = 15 * 1024 * 1024;
const MAX_DESCRIPTION = 500;
const MAX_TAGS = 6;
const MAX_TAG_LENGTH = 24;
const COVER_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function prettifyTitle(filename: string): string {
  const base = filename.replace(/\.sloopsong$/i, '').trim();
  if (!base) return '';
  return base.charAt(0).toUpperCase() + base.slice(1);
}

function parseTags(raw: string): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const part of raw.split(',')) {
    const tag = part.trim().replace(/^#/, '').trim();
    if (!tag) continue;
    const key = tag.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(tag);
  }
  return out;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

async function readJson(response: Response): Promise<unknown> {
  try {
    return (await response.json()) as unknown;
  } catch {
    return null;
  }
}

export default function UploadForm() {
  const { user, status, openAuth } = useAuth();
  const { toast } = useToast();
  const router = useRouter();
  const uid = useId();

  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState('');
  const [genre, setGenre] = useState('');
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
  const coverInputRef = useRef<HTMLInputElement>(null);
  const audioInputRef = useRef<HTMLInputElement>(null);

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

  if (status === 'loading') {
    return <p className="muted">Comprobando sesión…</p>;
  }

  if (!user) {
    return (
      <section className="access-cta" aria-labelledby="upload-gate-title">
        <Icon name="lock" size={30} />
        <h2 className="access-cta__title" id="upload-gate-title">
          Entra para subir tu canción
        </h2>
        <p className="access-cta__text">
          Para publicar un proyecto <code>.sloopsong</code> hace falta una cuenta: la canción quedará asociada a tu
          perfil. Entra con tu usuario o crea una cuenta nueva.
        </p>
        <div className="access-cta__actions">
          <button type="button" className="btn btn--primary" onClick={() => openAuth('login')}>
            ENTRAR
          </button>
          <button type="button" className="btn btn--outline" onClick={() => openAuth('register')}>
            CREAR CUENTA
          </button>
        </div>
      </section>
    );
  }

  const chooseMainFile = (chosen: File | null) => {
    setFile(chosen);
    setError(null);
    if (chosen) {
      setTitle((prev) => (prev.trim() === '' ? prettifyTitle(chosen.name) : prev));
    }
  };

  const onDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragOver(false);
    const dropped = event.dataTransfer.files[0];
    if (dropped) chooseMainFile(dropped);
  };

  const validate = (): string | null => {
    if (!file) return 'Selecciona un archivo .sloopsong.';
    if (!file.name.toLowerCase().endsWith('.sloopsong')) {
      return 'El archivo debe tener la extensión .sloopsong.';
    }
    if (file.size === 0) return 'El archivo .sloopsong está vacío.';
    if (file.size > MAX_SLOPSONG_BYTES) return 'El archivo .sloopsong no puede superar los 6 MB.';
    const cleanTitle = title.trim();
    if (cleanTitle.length < 2 || cleanTitle.length > 80) {
      return 'El título debe tener entre 2 y 80 caracteres.';
    }
    if (!GENRES.includes(genre as (typeof GENRES)[number])) return 'Elige un género de la lista.';
    if (description.length > MAX_DESCRIPTION) {
      return `La descripción no puede superar los ${MAX_DESCRIPTION} caracteres.`;
    }
    if (tags.length > MAX_TAGS) return `Se admiten como máximo ${MAX_TAGS} etiquetas.`;
    if (tags.some((tag) => tag.length > MAX_TAG_LENGTH)) {
      return `Cada etiqueta puede tener como máximo ${MAX_TAG_LENGTH} caracteres.`;
    }
    if (cover) {
      if (cover.size > MAX_COVER_BYTES) return 'La portada no puede superar los 3 MB.';
      if (cover.type && !COVER_TYPES.includes(cover.type)) return 'La portada debe ser JPEG, PNG o WebP.';
    }
    if (audio && audio.size > MAX_AUDIO_BYTES) {
      return 'El audio de vista previa no puede superar los 15 MB.';
    }
    return null;
  };

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting || !file) return;
    setError(null);
    const problem = validate();
    if (problem) {
      setError(problem);
      return;
    }

    const formData = new FormData();
    formData.append('file', file);
    formData.append('title', title.trim());
    formData.append('genre', genre);
    formData.append('description', description.trim());
    if (tags.length > 0) formData.append('tags', tags.join(','));
    if (cover) formData.append('cover', cover);
    if (audio) formData.append('audio', audio);

    setSubmitting(true);
    try {
      let response: Response;
      try {
        response = await fetch('/api/songs', {
          method: 'POST',
          body: formData,
          credentials: 'same-origin',
        });
      } catch {
        setError('No se pudo conectar con el servidor');
        return;
      }

      const data = await readJson(response);
      if (response.status === 401) {
        const message =
          isRecord(data) && typeof data.error === 'string' && data.error
            ? data.error
            : 'Tu sesión ha caducado. Entra de nuevo para subir la canción.';
        setError(message);
        openAuth('login');
        return;
      }
      if (!response.ok) {
        const message =
          isRecord(data) && typeof data.error === 'string' && data.error
            ? data.error
            : `No se pudo subir la canción (error ${response.status}).`;
        setError(message);
        return;
      }
      const song = isRecord(data) && isRecord(data.song) ? data.song : null;
      const url = song && typeof song.url === 'string' ? song.url : null;
      if (!url) {
        setError('Respuesta inesperada del servidor');
        return;
      }
      toast('Canción publicada', 'success');
      router.push(url);
      router.refresh();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="upload-grid">
      <form className="panel form upload-form" onSubmit={onSubmit} noValidate aria-busy={submitting}>
        <div className="field">
          <span className="field__label">Archivo .sloopsong (obligatorio)</span>
          <div
            className={`dropzone ${dragOver ? 'is-over' : ''} ${file ? 'has-file' : ''}`}
            onDragOver={(event) => {
              event.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={onDrop}
          >
            <Icon name="upload" size={28} />
            {file ? (
              <>
                <p className="dropzone__file">{file.name}</p>
                <p className="dropzone__meta">{formatSize(file.size)} · listo para validar</p>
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
              onChange={(event) => chooseMainFile(event.target.files?.[0] ?? null)}
            />
          </div>
        </div>

        <div className="form-row">
          <div className="field">
            <label htmlFor={`${uid}-title`}>Título</label>
            <input
              id={`${uid}-title`}
              name="title"
              type="text"
              required
              minLength={2}
              maxLength={80}
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              placeholder="Entre 2 y 80 caracteres"
            />
          </div>
          <div className="field">
            <label htmlFor={`${uid}-genre`}>Género</label>
            <select
              id={`${uid}-genre`}
              name="genre"
              required
              value={genre}
              onChange={(event) => setGenre(event.target.value)}
            >
              <option value="">Elige un género</option>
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
            name="description"
            rows={4}
            maxLength={MAX_DESCRIPTION}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            placeholder="Cuenta cómo hiciste la canción (opcional, máx. 500 caracteres)"
          />
          <p className="field__hint">{description.length}/{MAX_DESCRIPTION}</p>
        </div>

        <div className="field">
          <label htmlFor={`${uid}-tags`}>Etiquetas</label>
          <input
            id={`${uid}-tags`}
            name="tags"
            type="text"
            value={tagsRaw}
            onChange={(event) => setTagsRaw(event.target.value)}
            placeholder="techno, analógico, nocturna"
            aria-describedby={`${uid}-tags-hint`}
          />
          <p className="field__hint" id={`${uid}-tags-hint`}>
            Separadas por comas, hasta 6, máx. 24 caracteres cada una.
            {tags.length > 0 ? ` (${tags.length}/6)` : ''}
          </p>
          {tags.length > 0 && (
            <ul className="taglist" aria-label="Etiquetas escritas">
              {tags.map((tag) => (
                <li key={tag}>#{tag}</li>
              ))}
            </ul>
          )}
        </div>

        <div className="form-row">
          <div className="field">
            <label htmlFor={`${uid}-cover`}>Portada (opcional)</label>
            <input
              ref={coverInputRef}
              id={`${uid}-cover`}
              name="cover"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={(event) => {
                setCover(event.target.files?.[0] ?? null);
                setError(null);
              }}
            />
            <p className="field__hint">JPEG, PNG o WebP · máx. 3 MB · mínimo 200×200 px. Se convierte automáticamente a WebP (máx. 600×600 px) para reducir su peso. Si no eliges, se genera una.</p>
            {cover && (
              <div className="chosen-file">
                {coverPreview && <img src={coverPreview} alt="Vista previa de la portada" />}
                <span>{cover.name}</span>
                <button
                  type="button"
                  className="icon-btn"
                  onClick={() => {
                    setCover(null);
                    if (coverInputRef.current) coverInputRef.current.value = '';
                  }}
                  aria-label="Quitar portada"
                >
                  <Icon name="xmark" size={16} />
                </button>
              </div>
            )}
          </div>
          <div className="field">
            <label htmlFor={`${uid}-audio`}>Audio de vista previa (opcional)</label>
            <input
              ref={audioInputRef}
              id={`${uid}-audio`}
              name="audio"
              type="file"
              accept="audio/mpeg,audio/ogg,audio/wav,audio/mp4,.mp3,.ogg,.wav,.m4a"
              onChange={(event) => {
                setAudio(event.target.files?.[0] ?? null);
                setError(null);
              }}
            />
            <p className="field__hint">MP3, OGG, WAV o M4A · máx. 15 MB.</p>
            {audio && (
              <div className="chosen-audio">
                <span className="chosen-audio__name">{audio.name}</span>
                <button
                  type="button"
                  className="icon-btn"
                  onClick={() => {
                    setAudio(null);
                    if (audioInputRef.current) audioInputRef.current.value = '';
                  }}
                  aria-label="Quitar audio"
                >
                  <Icon name="xmark" size={16} />
                </button>
                {audioPreview && <audio controls src={audioPreview} preload="metadata" />}
              </div>
            )}
          </div>
        </div>

        <p className="form-help">
          <Icon name="info" size={16} />
          <span>
            La ficha reproduce el <code>.sloopsong</code> con el motor nativo SLOOP en el navegador. El audio de vista
            previa es opcional: adjúntalo solo si quieres una vista previa MP3 adicional.
          </span>
        </p>

        {error && (
          <div className="form-error form-error--panel" role="alert">
            <Icon name="warning" size={18} />
            <span>{error}</span>
          </div>
        )}

        <button
          type="submit"
          className="btn btn--primary btn--block btn--lg"
          disabled={submitting}
          aria-busy={submitting}
        >
          <Icon name="upload" size={18} /> {submitting ? 'SUBIENDO…' : 'PUBLICAR CANCIÓN'}
        </button>
      </form>

      <aside className="panel upload-side" aria-labelledby="upload-limits-title">
        <h2 className="panel__title" id="upload-limits-title">
          REQUISITOS Y LÍMITES
        </h2>
        <ul className="upload-checks">
          <li>
            <Icon name="checkmark" size={14} />
            <span>
              <code>.sloopsong</code> obligatorio, máx. 6 MB y formato FUN6 (SLOOP 2.6 o superior). BPM, tonalidad,
              pistas y secciones se leen del proyecto.
            </span>
          </li>
          <li>
            <Icon name="checkmark" size={14} />
            <span>Título de 2 a 80 caracteres, género de la lista, descripción ≤ 500 y hasta 6 etiquetas de ≤ 24.</span>
          </li>
          <li>
            <Icon name="checkmark" size={14} />
            <span>
              Portada opcional JPEG, PNG o WebP ≤ 3 MB y mínimo 200×200 px; se convierte automáticamente a WebP de 600×600 px como máximo para reducir su peso. Si falta, se genera una portada propia con el color del género.
            </span>
          </li>
          <li>
            <Icon name="checkmark" size={14} />
            <span>Audio de vista previa opcional MP3, OGG, WAV o M4A ≤ 15 MB.</span>
          </li>
          <li>
            <Icon name="info" size={14} />
            <span>
              La ficha reproduce el <code>.sloopsong</code> con el motor nativo SLOOP 2.8.5 (WASM) y permite exportar
              WAV. El archivo no incluye samples de usuario USR, parches FM6 de usuario ni kits SYN.
            </span>
          </li>
          <li>
            <Icon name="info" size={14} />
            <span>
              Se guarda tu archivo original para que la descarga devuelva exactamente el mismo archivo.
            </span>
          </li>
          <li>
            <Icon name="info" size={14} />
            <span>La canción se publica en tu perfil como @{user.username}.</span>
          </li>
        </ul>
      </aside>
    </div>
  );
}
