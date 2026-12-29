import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { buildConfig, type AppConfig, type ConfigOverrides } from './config.js';
import { openDatabase, type DB } from './db.js';
import {
  HttpError,
  avatarSeedFor,
  clearSessionCookie,
  createRateLimiter,
  createSession,
  destroySession,
  findSessionUser,
  getSessionToken,
  hashPassword,
  setSessionCookie,
  verifyPassword,
  type UserRow,
} from './auth.js';
import {
  GENRES,
  SONG_SELECT,
  contentTypeForFile,
  getSongDetail,
  getSongJoinedRow,
  getSongRow,
  listSongs,
  renderCoverSvg,
  resolveStoredPath,
  safeUnlink,
  slugify,
  toSongDetail,
  toSongSummary,
  type SongDetail,
  type SongJoinedRow,
  type SongSummary,
} from './songs.js';
import { SloopError, parseSloopSong } from './sloopsong.js';

export interface AppOptions extends ConfigOverrides {
  /** Inyectable en tests. */
  db?: DB;
  rateLimit?: { limit?: number; windowMs?: number };
}

export interface SloophubApp {
  app: express.Express;
  db: DB;
  config: AppConfig;
  close: () => void;
}

interface ListRow {
  id: number;
  user_id: number;
  name: string;
  description: string;
  is_public: number;
  created_at: string;
  updated_at: string;
  username: string;
  display_name: string;
  avatar_seed: string;
}

/* ------------------------------- validación ------------------------------- */

function parseWith<T extends z.ZodTypeAny>(schema: T, data: unknown): z.infer<T> {
  const result = schema.safeParse(data);
  if (!result.success) {
    const issue = result.error.issues[0];
    const field = issue?.path?.join('.');
    const message = issue?.message ?? 'Datos inválidos';
    throw new HttpError(400, field ? `${field}: ${message}` : message, 'VALIDATION_ERROR');
  }
  return result.data;
}

const usernameSchema = z
  .string({ required_error: 'El usuario es obligatorio' })
  .trim()
  .regex(/^[a-z0-9_]{3,24}$/, 'el usuario debe tener 3–24 caracteres y solo [a-z0-9_]');

const registerSchema = z.object({
  username: usernameSchema,
  displayName: z
    .string({ required_error: 'El nombre visible es obligatorio' })
    .trim()
    .min(1, 'el nombre visible es obligatorio')
    .max(40, 'el nombre visible no puede superar 40 caracteres'),
  password: z
    .string({ required_error: 'La contraseña es obligatoria' })
    .min(8, 'la contraseña debe tener al menos 8 caracteres')
    .max(200, 'la contraseña es demasiado larga'),
});

const loginSchema = z.object({
  username: z.string({ required_error: 'El usuario es obligatorio' }).trim().min(1, 'el usuario es obligatorio').max(64, 'usuario demasiado largo'),
  password: z.string({ required_error: 'La contraseña es obligatoria' }).min(1, 'la contraseña es obligatoria').max(200, 'contraseña demasiado larga'),
});

const createSongSchema = z.object({
  title: z
    .string({ required_error: 'El título es obligatorio' })
    .trim()
    .min(2, 'el título debe tener entre 2 y 80 caracteres')
    .max(80, 'el título debe tener entre 2 y 80 caracteres'),
  genre: z.enum(GENRES, {
    errorMap: () => ({ message: `el género debe ser uno de: ${GENRES.join(', ')}` }),
  }),
  description: z
    .string()
    .trim()
    .max(500, 'la descripción no puede superar 500 caracteres')
    .optional()
    .default(''),
});

function parseTagsInput(raw: unknown): string[] {
  if (raw === undefined || raw === null) return [];
  const text = typeof raw === 'string' ? raw.trim() : '';
  if (!text) return [];
  let parts: unknown[];
  if (text.startsWith('[')) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch {
      throw new HttpError(400, 'tags: el JSON no es válido', 'VALIDATION_ERROR');
    }
    if (!Array.isArray(parsed)) throw new HttpError(400, 'tags: se esperaba una lista', 'VALIDATION_ERROR');
    parts = parsed;
  } else {
    parts = text.split(',');
  }
  const out: string[] = [];
  const seen = new Set<string>();
  for (const part of parts) {
    if (typeof part !== 'string') throw new HttpError(400, 'tags: cada etiqueta debe ser texto', 'VALIDATION_ERROR');
    const tag = part.trim().replace(/^#/, '');
    if (!tag) continue;
    if (tag.length > 24) throw new HttpError(400, 'cada tag puede tener como máximo 24 caracteres', 'VALIDATION_ERROR');
    if (!/^[\p{L}\p{N} _\-+#.]{1,24}$/u.test(tag)) {
      throw new HttpError(400, `tag no válido: "${tag}"`, 'VALIDATION_ERROR');
    }
    const key = tag.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(tag);
    }
  }
  if (out.length > 6) throw new HttpError(400, 'se admiten como máximo 6 tags', 'VALIDATION_ERROR');
  return out;
}

const createListSchema = z.object({
  name: z
    .string({ required_error: 'El nombre es obligatorio' })
    .trim()
    .min(1, 'el nombre es obligatorio')
    .max(40, 'el nombre no puede superar 40 caracteres'),
  description: z.string().trim().max(300, 'la descripción no puede superar 300 caracteres').optional().default(''),
  isPublic: z.boolean().optional().default(false),
});

const updateListSchema = z.object({
  name: z.string().trim().min(1, 'el nombre es obligatorio').max(40, 'el nombre no puede superar 40 caracteres').optional(),
  description: z.string().trim().max(300, 'la descripción no puede superar 300 caracteres').optional(),
  isPublic: z.boolean().optional(),
});

const addSongToListSchema = z.object({
  songId: z.coerce.number().int().positive('songId debe ser un entero positivo'),
});

function parseIdParam(value: string | undefined, label = 'id'): number {
  if (!value || !/^\d{1,12}$/.test(value)) {
    throw new HttpError(400, `${label} no válido`, 'INVALID_ID');
  }
  const n = Number(value);
  if (!Number.isSafeInteger(n) || n < 1) throw new HttpError(400, `${label} no válido`, 'INVALID_ID');
  return n;
}

/* ----------------------------- detección archivos --------------------------- */

function detectImage(buf: Buffer): { ext: 'jpg' | 'png' | 'webp'; mime: string } | null {
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return { ext: 'jpg', mime: 'image/jpeg' };
  }
  if (
    buf.length >= 8 &&
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return { ext: 'png', mime: 'image/png' };
  }
  if (
    buf.length >= 12 &&
    buf.toString('ascii', 0, 4) === 'RIFF' &&
    buf.toString('ascii', 8, 12) === 'WEBP'
  ) {
    return { ext: 'webp', mime: 'image/webp' };
  }
  return null;
}

interface AudioType {
  ext: 'mp3' | 'ogg' | 'wav' | 'm4a';
  mime: string;
  extensions: string[];
}

function detectAudio(buf: Buffer): AudioType | null {
  if (buf.length >= 4 && buf.toString('ascii', 0, 4) === 'OggS') {
    return { ext: 'ogg', mime: 'audio/ogg', extensions: ['.ogg', '.oga'] };
  }
  if (
    buf.length >= 12 &&
    buf.toString('ascii', 0, 4) === 'RIFF' &&
    buf.toString('ascii', 8, 12) === 'WAVE'
  ) {
    return { ext: 'wav', mime: 'audio/wav', extensions: ['.wav'] };
  }
  if (buf.length >= 12 && buf.toString('ascii', 4, 8) === 'ftyp') {
    return { ext: 'm4a', mime: 'audio/mp4', extensions: ['.m4a', '.mp4'] };
  }
  if (
    buf.length >= 3 &&
    ((buf[0] === 0x49 && buf[1] === 0x44 && buf[2] === 0x33) ||
      (buf[0] === 0xff && (buf[1]! & 0xe0) === 0xe0))
  ) {
    return { ext: 'mp3', mime: 'audio/mpeg', extensions: ['.mp3'] };
  }
  return null;
}

/* -------------------------------- app ------------------------------------ */

export function createApp(options: AppOptions = {}): SloophubApp {
  const config = buildConfig(options);
  const db = options.db ?? openDatabase(config.dbPath);
  fs.mkdirSync(config.dataDir, { recursive: true });
  fs.mkdirSync(config.uploadDir, { recursive: true });

  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', false);

  /* Cabeceras de seguridad básicas */
  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'same-origin');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'self'; img-src 'self' data: blob:; media-src 'self' blob:; style-src 'self' 'unsafe-inline'; font-src 'self'; script-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'self'",
    );
    next();
  });

  /* Comprobación de Origin en mutaciones si APP_ORIGIN está definido */
  app.use((req, _res, next) => {
    if (config.appOrigin && ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
      const origin = req.headers.origin;
      if (origin && origin !== config.appOrigin) {
        next(new HttpError(403, 'Origen no permitido', 'BAD_ORIGIN'));
        return;
      }
    }
    next();
  });

  /* Parseo de cookies de sesión */
  app.use((req, res, next) => {
    const token = getSessionToken(req);
    const user = findSessionUser(db, token);
    res.locals.user = user;
    res.locals.token = token;
    next();
  });

  app.use(express.json({ limit: '64kb' }));

  const currentUser = (res: Response): UserRow | null => (res.locals.user as UserRow | null) ?? null;
  const requireUser = (res: Response): UserRow => {
    const user = currentUser(res);
    if (!user) throw new HttpError(401, 'Debes iniciar sesión', 'UNAUTHENTICATED');
    return user;
  };
  /** Middleware de autenticación: se coloca ANTES de multer para no bufferizar cuerpos anónimos. */
  const requireAuth = (_req: Request, res: Response, next: NextFunction): void => {
    try {
      requireUser(res);
      next();
    } catch (err) {
      next(err);
    }
  };

  /* ------------------------------- helpers -------------------------------- */

  const serializeList = (row: ListRow, viewerId: number | null, containsSong?: boolean) => {
    const count = db
      .prepare('SELECT COUNT(*) AS c FROM list_songs WHERE list_id = ?')
      .get(row.id) as { c: number };
    const covers = db
      .prepare(
        `SELECT s.id FROM list_songs ls JOIN songs s ON s.id = ls.song_id
         WHERE ls.list_id = ? ORDER BY ls.added_at DESC, s.id DESC LIMIT 4`,
      )
      .all(row.id) as { id: number }[];
    return {
      id: row.id,
      name: row.name,
      description: row.description,
      isPublic: Boolean(row.is_public),
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      username: row.username,
      displayName: row.display_name,
      avatarSeed: row.avatar_seed,
      isOwner: viewerId !== null && viewerId === row.user_id,
      songCount: count.c,
      covers: covers.map((c) => `/api/songs/${c.id}/cover`),
      ...(containsSong === undefined ? {} : { containsSong }),
    };
  };

  const getListRow = (id: number): ListRow | undefined =>
    db
      .prepare(
        `SELECT l.*, u.username, u.display_name, u.avatar_seed
         FROM lists l JOIN users u ON u.id = l.user_id WHERE l.id = ?`,
      )
      .get(id) as ListRow | undefined;

  const getListForOwner = (id: number, user: UserRow): ListRow => {
    const row = getListRow(id);
    if (!row) throw new HttpError(404, 'Lista no encontrada', 'LIST_NOT_FOUND');
    if (row.user_id !== user.id) {
      if (!row.is_public) throw new HttpError(404, 'Lista no encontrada', 'LIST_NOT_FOUND');
      throw new HttpError(403, 'Solo el dueño puede modificar esta lista', 'FORBIDDEN');
    }
    return row;
  };

  const listSongsForList = (listId: number, viewerId: number | null): SongSummary[] => {
    const rows = db
      .prepare(
        `${SONG_SELECT} JOIN list_songs ls ON ls.song_id = s.id
         WHERE ls.list_id = ? ORDER BY ls.added_at DESC, s.id DESC`,
      )
      .all(viewerId ?? 0, listId) as SongJoinedRow[];
    return rows.map(toSongSummary);
  };

  const publicUser = (user: UserRow) => ({
    username: user.username,
    displayName: user.display_name,
    avatarSeed: user.avatar_seed,
    bio: user.bio,
    createdAt: user.created_at,
  });

  /* ------------------------------ health ---------------------------------- */

  app.get('/api/health', (_req, res) => {
    const songs = (db.prepare('SELECT COUNT(*) AS c FROM songs').get() as { c: number }).c;
    const users = (db.prepare('SELECT COUNT(*) AS c FROM users').get() as { c: number }).c;
    res.json({ ok: true, songs, users });
  });

  /* ------------------------------- auth ----------------------------------- */

  const authLimit = options.rateLimit?.limit ?? 20;
  const authWindow = options.rateLimit?.windowMs ?? 10 * 60 * 1000;
  const authRateLimiter = createRateLimiter({
    limit: authLimit,
    windowMs: authWindow,
    message: 'Demasiados intentos. Inténtalo de nuevo más tarde.',
  });

  app.post('/api/auth/register', authRateLimiter, async (req, res) => {
    const body = parseWith(registerSchema, req.body);
    const existing = db.prepare('SELECT id FROM users WHERE username = ?').get(body.username);
    if (existing) {
      throw new HttpError(409, 'Ese nombre de usuario ya está en uso', 'USERNAME_TAKEN');
    }
    const passwordHash = await hashPassword(body.password);
    const now = new Date().toISOString();
    let userId: number;
    try {
      const info = db
        .prepare(
          'INSERT INTO users (username, display_name, password_hash, bio, avatar_seed, created_at) VALUES (?, ?, ?, ?, ?, ?)',
        )
        .run(body.username, body.displayName, passwordHash, '', avatarSeedFor(body.username), now);
      userId = Number(info.lastInsertRowid);
    } catch (err) {
      const message = err instanceof Error ? err.message : '';
      if (message.includes('UNIQUE')) {
        throw new HttpError(409, 'Ese nombre de usuario ya está en uso', 'USERNAME_TAKEN');
      }
      throw err;
    }
    const session = createSession(db, userId);
    setSessionCookie(res, session.token, config);
    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as UserRow;
    res.status(201).json({ user: publicUser(user) });
  });

  app.post('/api/auth/login', authRateLimiter, async (req, res) => {
    const body = parseWith(loginSchema, req.body);
    const user = db.prepare('SELECT * FROM users WHERE username = ?').get(body.username) as UserRow | undefined;
    // Comparación en tiempo constante también cuando el usuario no existe.
    const stored = user?.password_hash ?? `scrypt$${'00'.repeat(16)}$${'00'.repeat(64)}`;
    const ok = await verifyPassword(body.password, stored);
    if (!user || !ok) {
      throw new HttpError(401, 'Usuario o contraseña incorrectos', 'INVALID_CREDENTIALS');
    }
    const session = createSession(db, user.id);
    setSessionCookie(res, session.token, config);
    res.json({ user: publicUser(user) });
  });

  app.post('/api/auth/logout', (req, res) => {
    destroySession(db, res.locals.token as string | null);
    clearSessionCookie(res, config);
    res.json({ ok: true });
  });

  app.get('/api/auth/me', (_req, res) => {
    const user = requireUser(res);
    res.json({ user: publicUser(user) });
  });

  app.get('/api/me/likes', (_req, res) => {
    const user = requireUser(res);
    const rows = db
      .prepare(
        `${SONG_SELECT} JOIN likes ml ON ml.song_id = s.id AND ml.user_id = ?
         ORDER BY ml.created_at DESC, ml.rowid DESC`,
      )
      .all(user.id, user.id) as SongJoinedRow[];
    res.json({ items: rows.map(toSongSummary) });
  });

  /* ------------------------------- songs ---------------------------------- */

  const optionalAuthViewer = (res: Response): number | null => currentUser(res)?.id ?? null;

  app.get('/api/songs', (req, res) => {
    const intParam = (raw: unknown, label: string, min: number, max: number): number | undefined => {
      if (raw === undefined || raw === '') return undefined;
      if (typeof raw !== 'string' || !/^\d+$/.test(raw)) {
        throw new HttpError(400, `${label} debe ser un número entero`, 'VALIDATION_ERROR');
      }
      const n = Number(raw);
      if (n < min || n > max) throw new HttpError(400, `${label} debe estar entre ${min} y ${max}`, 'VALIDATION_ERROR');
      return n;
    };
    const limit = intParam(req.query.limit, 'limit', 1, 50) ?? 24;
    const offset = intParam(req.query.offset, 'offset', 0, 1000000) ?? 0;
    const bpmMin = intParam(req.query.bpmMin, 'bpmMin', 0, 400);
    const bpmMax = intParam(req.query.bpmMax, 'bpmMax', 0, 400);
    if (bpmMin !== undefined && bpmMax !== undefined && bpmMin > bpmMax) {
      throw new HttpError(400, 'bpmMin no puede ser mayor que bpmMax', 'VALIDATION_ERROR');
    }
    const sortRaw = typeof req.query.sort === 'string' ? req.query.sort : undefined;
    if (sortRaw && sortRaw !== 'popular' && sortRaw !== 'newest') {
      throw new HttpError(400, 'sort debe ser popular o newest', 'VALIDATION_ERROR');
    }
    const sort: 'popular' | 'newest' = sortRaw === 'newest' ? 'newest' : 'popular';
    const q = typeof req.query.q === 'string' ? req.query.q.slice(0, 100) : undefined;
    const genre = typeof req.query.genre === 'string' && req.query.genre ? req.query.genre : undefined;
    const firmware =
      typeof req.query.firmware === 'string' && req.query.firmware ? req.query.firmware : undefined;
    res.json(
      listSongs(
        db,
        { q, genre, bpmMin, bpmMax, firmware, sort, limit, offset },
        optionalAuthViewer(res),
      ),
    );
  });

  app.get('/api/songs/:id', (req, res) => {
    const id = parseIdParam(req.params.id);
    const detail = getSongDetail(db, id, optionalAuthViewer(res));
    if (!detail) throw new HttpError(404, 'Canción no encontrada', 'SONG_NOT_FOUND');
    res.json(detail);
  });

  const upload = multer({
    storage: multer.memoryStorage(),
    limits: {
      fileSize: 15 * 1024 * 1024,
      files: 3,
      fields: 10,
      fieldSize: 16 * 1024,
      fieldNameSize: 64,
    },
  });
  const uploadFields = upload.fields([
    { name: 'file', maxCount: 1 },
    { name: 'cover', maxCount: 1 },
    { name: 'audio', maxCount: 1 },
  ]);

  const fileFrom = (req: Request, field: string): Express.Multer.File | undefined => {
    const files = req.files as Record<string, Express.Multer.File[]> | undefined;
    return files?.[field]?.[0];
  };

  app.post('/api/songs', requireAuth, uploadFields, (req, res) => {
    const user = requireUser(res);
    const body = parseWith(createSongSchema, req.body);
    const tags = parseTagsInput(req.body?.tags);

    const file = fileFrom(req, 'file');
    if (!file) throw new HttpError(400, 'El archivo .sloopsong es obligatorio', 'FILE_REQUIRED');
    if (!/\.sloopsong$/i.test(file.originalname)) {
      throw new HttpError(400, 'El archivo debe tener extensión .sloopsong', 'INVALID_FILE_TYPE');
    }
    if (file.size > 6 * 1024 * 1024) {
      throw new HttpError(413, 'El archivo .sloopsong no puede superar 6 MB', 'FILE_TOO_LARGE');
    }

    let parsed;
    try {
      parsed = parseSloopSong(file.buffer);
    } catch (err) {
      if (err instanceof SloopError) {
        throw new HttpError(err.status, err.message, err.code);
      }
      throw err;
    }
    const project = parsed.project;
    const firmware = project.firmware || 'DESCONOCIDO';

    let coverBuf: Buffer | null = null;
    let coverExt = '';
    const coverFile = fileFrom(req, 'cover');
    if (coverFile) {
      if (coverFile.size > 3 * 1024 * 1024) {
        throw new HttpError(413, 'La portada no puede superar 3 MB', 'FILE_TOO_LARGE');
      }
      const detected = detectImage(coverFile.buffer);
      if (!detected) {
        throw new HttpError(
          400,
          'La portada debe ser JPEG, PNG o WebP (SVG no permitido)',
          'INVALID_COVER',
        );
      }
      const coverOriginalExt = path.extname(coverFile.originalname).toLowerCase();
      if (coverOriginalExt) {
        const allowedExts =
          detected.ext === 'jpg' ? ['.jpg', '.jpeg'] : [`.${detected.ext}`];
        if (!allowedExts.includes(coverOriginalExt)) {
          throw new HttpError(
            400,
            'La extensión de la portada no coincide con su contenido',
            'INVALID_COVER',
          );
        }
      }
      coverBuf = coverFile.buffer;
      coverExt = `.${detected.ext}`;
    }

    let audioBuf: Buffer | null = null;
    let audioExt = '';
    const audioFile = fileFrom(req, 'audio');
    if (audioFile) {
      if (audioFile.size > 15 * 1024 * 1024) {
        throw new HttpError(413, 'El audio no puede superar 15 MB', 'FILE_TOO_LARGE');
      }
      const detected = detectAudio(audioFile.buffer);
      if (!detected) {
        throw new HttpError(400, 'El audio debe ser MP3, OGG, WAV o M4A', 'INVALID_AUDIO');
      }
      const originalExt = path.extname(audioFile.originalname).toLowerCase();
      if (!detected.extensions.includes(originalExt)) {
        throw new HttpError(400, 'La extensión del audio no coincide con su contenido', 'INVALID_AUDIO');
      }
      const mime = audioFile.mimetype.toLowerCase();
      const mimeOk =
        mime.startsWith('audio/') ||
        mime === 'application/ogg' ||
        mime === 'application/octet-stream';
      if (!mimeOk) {
        throw new HttpError(400, 'El tipo MIME del audio no es válido', 'INVALID_AUDIO');
      }
      audioBuf = audioFile.buffer;
      audioExt = `.${detected.ext}`;
    }

    const written: string[] = [];
    const writeUpload = (buf: Buffer, ext: string): string => {
      const name = `${crypto.randomUUID()}${ext}`;
      const abs = path.join(config.uploadDir, name);
      fs.writeFileSync(abs, buf, { flag: 'wx' });
      written.push(abs);
      return `uploads/${name}`;
    };

    try {
      const fileRel = writeUpload(file.buffer, '.sloopsong');
      const coverRel = coverBuf ? writeUpload(coverBuf, coverExt) : null;
      const audioRel = audioBuf ? writeUpload(audioBuf, audioExt) : null;
      const now = new Date().toISOString();

      const insert = db.transaction((): number => {
        const info = db
          .prepare(
            `INSERT INTO songs (user_id, title, genre, description, tags_json, bpm, musical_key, duration_sec,
               firmware, format_version, file_path, file_bytes, cover_path, audio_path, sections_json,
               tracks_json, pattern_length, order_json, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          )
          .run(
            user.id,
            body.title,
            body.genre,
            body.description,
            JSON.stringify(tags),
            project.bpm,
            project.key,
            project.durationSec,
            firmware,
            project.formatVersion,
            fileRel,
            file.buffer.length,
            coverRel,
            audioRel,
            JSON.stringify(project.sections),
            JSON.stringify(project.tracks),
            project.patternLength,
            JSON.stringify({ loop: project.loop }),
            now,
          );
        return Number(info.lastInsertRowid);
      });

      const songId = insert();
      const row = getSongJoinedRow(db, songId, user.id);
      if (!row) throw new HttpError(500, 'No se pudo recuperar la canción creada', 'INTERNAL_ERROR');
      res.status(201).json({ song: toSongDetail(row, user.id) });
    } catch (err) {
      for (const abs of written) safeUnlink(abs);
      throw err;
    }
  });

  app.delete('/api/songs/:id', (req, res) => {
    const user = requireUser(res);
    const id = parseIdParam(req.params.id);
    const row = getSongRow(db, id);
    if (!row) throw new HttpError(404, 'Canción no encontrada', 'SONG_NOT_FOUND');
    if (row.user_id !== user.id) {
      throw new HttpError(403, 'No puedes eliminar una canción que no es tuya', 'FORBIDDEN');
    }
    db.prepare('DELETE FROM songs WHERE id = ?').run(id);
    // Solo se borran los archivos subidos por usuarios; los assets demo de public/ son compartidos.
    for (const rel of [row.file_path, row.cover_path, row.audio_path]) {
      if (rel && rel.startsWith('uploads/')) {
        const abs = resolveStoredPath(config, rel);
        if (abs) safeUnlink(abs);
      }
    }
    res.json({ ok: true });
  });

  const sendFileWithRange = (
    req: Request,
    res: Response,
    absPath: string,
    contentType: string,
    extraHeaders: Record<string, string>,
  ): void => {
    const stat = fs.statSync(absPath);
    const size = stat.size;
    res.setHeader('Content-Type', contentType);
    res.setHeader('Accept-Ranges', 'bytes');
    for (const [k, v] of Object.entries(extraHeaders)) res.setHeader(k, v);

    const rangeHeader = req.headers.range;
    if (rangeHeader) {
      const match = /^bytes=(\d*)-(\d*)$/.exec(rangeHeader.trim());
      if (!match || (match[1] === '' && match[2] === '')) {
        res.setHeader('Content-Range', `bytes */${size}`);
        res.status(416).json({ error: 'Rango no válido', code: 'INVALID_RANGE' });
        return;
      }
      let start: number;
      let end: number;
      if (match[1] === '') {
        const suffix = Number(match[2]);
        if (!Number.isFinite(suffix) || suffix <= 0) {
          res.setHeader('Content-Range', `bytes */${size}`);
          res.status(416).json({ error: 'Rango no válido', code: 'INVALID_RANGE' });
          return;
        }
        start = Math.max(size - suffix, 0);
        end = size - 1;
      } else {
        start = Number(match[1]);
        end = match[2] === '' ? size - 1 : Math.min(Number(match[2]), size - 1);
      }
      if (!Number.isFinite(start) || !Number.isFinite(end) || start > end || start >= size) {
        res.setHeader('Content-Range', `bytes */${size}`);
        res.status(416).json({ error: 'Rango no válido', code: 'INVALID_RANGE' });
        return;
      }
      res.status(206);
      res.setHeader('Content-Range', `bytes ${start}-${end}/${size}`);
      res.setHeader('Content-Length', String(end - start + 1));
      if (req.method === 'HEAD') {
        res.end();
        return;
      }
      const stream = fs.createReadStream(absPath, { start, end });
      stream.on('error', () => res.destroy());
      stream.pipe(res);
      return;
    }

    res.status(200);
    res.setHeader('Content-Length', String(size));
    if (req.method === 'HEAD') {
      res.end();
      return;
    }
    const stream = fs.createReadStream(absPath);
    stream.on('error', () => res.destroy());
    stream.pipe(res);
  };

  app.get('/api/songs/:id/audio', (req, res) => {
    const id = parseIdParam(req.params.id);
    const row = getSongRow(db, id);
    if (!row) throw new HttpError(404, 'Canción no encontrada', 'SONG_NOT_FOUND');
    const abs = resolveStoredPath(config, row.audio_path);
    if (!abs || !fs.existsSync(abs)) {
      throw new HttpError(404, 'Esta canción no tiene vista previa de audio', 'AUDIO_NOT_FOUND');
    }
    sendFileWithRange(req, res, abs, contentTypeForFile(abs), {
      'Cache-Control': 'public, max-age=3600',
    });
  });

  app.get('/api/songs/:id/download', (req, res) => {
    const id = parseIdParam(req.params.id);
    const row = getSongRow(db, id);
    if (!row) throw new HttpError(404, 'Canción no encontrada', 'SONG_NOT_FOUND');
    const abs = resolveStoredPath(config, row.file_path);
    if (!abs || !fs.existsSync(abs)) {
      throw new HttpError(404, 'Archivo no encontrado', 'FILE_NOT_FOUND');
    }
    const filename = `${slugify(row.title)}.sloopsong`;
    res.setHeader('Content-Type', 'application/octet-stream');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('Content-Length', String(fs.statSync(abs).size));
    const stream = fs.createReadStream(abs);
    stream.on('error', () => res.destroy());
    stream.pipe(res);
  });

  app.get('/api/songs/:id/cover', (req, res) => {
    const id = parseIdParam(req.params.id);
    const row = getSongRow(db, id);
    if (!row) throw new HttpError(404, 'Canción no encontrada', 'SONG_NOT_FOUND');
    const abs = resolveStoredPath(config, row.cover_path);
    if (abs && fs.existsSync(abs)) {
      res.setHeader('Content-Type', contentTypeForFile(abs));
      res.setHeader('Cache-Control', 'public, max-age=86400');
      const stream = fs.createReadStream(abs);
      stream.on('error', () => res.destroy());
      stream.pipe(res);
      return;
    }
    const svg = renderCoverSvg({ title: row.title, genre: row.genre });
    res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.send(svg);
  });

  /* -------------------------------- likes --------------------------------- */

  app.post('/api/songs/:id/like', (req, res) => {
    const user = requireUser(res);
    const id = parseIdParam(req.params.id);
    const song = getSongRow(db, id);
    if (!song) throw new HttpError(404, 'Canción no encontrada', 'SONG_NOT_FOUND');
    db.prepare('INSERT OR IGNORE INTO likes (user_id, song_id, created_at) VALUES (?, ?, ?)').run(
      user.id,
      id,
      new Date().toISOString(),
    );
    const likes = (db.prepare('SELECT COUNT(*) AS c FROM likes WHERE song_id = ?').get(id) as { c: number }).c;
    res.json({ liked: true, likes });
  });

  app.delete('/api/songs/:id/like', (req, res) => {
    const user = requireUser(res);
    const id = parseIdParam(req.params.id);
    const song = getSongRow(db, id);
    if (!song) throw new HttpError(404, 'Canción no encontrada', 'SONG_NOT_FOUND');
    db.prepare('DELETE FROM likes WHERE user_id = ? AND song_id = ?').run(user.id, id);
    const likes = (db.prepare('SELECT COUNT(*) AS c FROM likes WHERE song_id = ?').get(id) as { c: number }).c;
    res.json({ liked: false, likes });
  });

  /* -------------------------------- lists --------------------------------- */

  app.get('/api/lists', (req, res) => {
    const user = requireUser(res);
    const rows = db
      .prepare(
        `SELECT l.*, u.username, u.display_name, u.avatar_seed
         FROM lists l JOIN users u ON u.id = l.user_id
         WHERE l.user_id = ? ORDER BY l.updated_at DESC, l.id DESC`,
      )
      .all(user.id) as ListRow[];
    const songIdRaw = req.query.songId;
    let songId: number | undefined;
    if (typeof songIdRaw === 'string' && songIdRaw !== '') {
      songId = parseIdParam(songIdRaw, 'songId');
    }
    const containsStmt = songId !== undefined
      ? db.prepare('SELECT 1 AS x FROM list_songs WHERE list_id = ? AND song_id = ?')
      : null;
    res.json({
      lists: rows.map((r) =>
        serializeList(r, user.id, containsStmt ? Boolean(containsStmt.get(r.id, songId)) : undefined),
      ),
    });
  });

  app.post('/api/lists', (req, res) => {
    const user = requireUser(res);
    const body = parseWith(createListSchema, req.body);
    const now = new Date().toISOString();
    const info = db
      .prepare(
        'INSERT INTO lists (user_id, name, description, is_public, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)',
      )
      .run(user.id, body.name, body.description, body.isPublic ? 1 : 0, now, now);
    const row = getListRow(Number(info.lastInsertRowid));
    if (!row) throw new HttpError(500, 'No se pudo crear la lista', 'INTERNAL_ERROR');
    res.status(201).json({ list: serializeList(row, user.id) });
  });

  app.get('/api/lists/:id', (req, res) => {
    const id = parseIdParam(req.params.id);
    const viewer = optionalAuthViewer(res);
    const row = getListRow(id);
    if (!row) throw new HttpError(404, 'Lista no encontrada', 'LIST_NOT_FOUND');
    const isOwner = viewer !== null && viewer === row.user_id;
    if (!row.is_public && !isOwner) throw new HttpError(404, 'Lista no encontrada', 'LIST_NOT_FOUND');
    res.json({
      list: serializeList(row, viewer),
      songs: listSongsForList(id, viewer),
    });
  });

  app.patch('/api/lists/:id', (req, res) => {
    const user = requireUser(res);
    const id = parseIdParam(req.params.id);
    const row = getListForOwner(id, user);
    const body = parseWith(updateListSchema, req.body);
    if (body.name === undefined && body.description === undefined && body.isPublic === undefined) {
      throw new HttpError(400, 'No hay campos que actualizar', 'VALIDATION_ERROR');
    }
    const next = {
      name: body.name ?? row.name,
      description: body.description ?? row.description,
      isPublic: body.isPublic ?? Boolean(row.is_public),
    };
    db.prepare('UPDATE lists SET name = ?, description = ?, is_public = ?, updated_at = ? WHERE id = ?').run(
      next.name,
      next.description,
      next.isPublic ? 1 : 0,
      new Date().toISOString(),
      id,
    );
    const updated = getListRow(id);
    if (!updated) throw new HttpError(404, 'Lista no encontrada', 'LIST_NOT_FOUND');
    res.json({ list: serializeList(updated, user.id) });
  });

  app.delete('/api/lists/:id', (req, res) => {
    const user = requireUser(res);
    const id = parseIdParam(req.params.id);
    getListForOwner(id, user);
    db.prepare('DELETE FROM lists WHERE id = ?').run(id);
    res.json({ ok: true });
  });

  app.post('/api/lists/:id/songs', (req, res) => {
    const user = requireUser(res);
    const id = parseIdParam(req.params.id);
    getListForOwner(id, user);
    const body = parseWith(addSongToListSchema, req.body);
    const song = getSongRow(db, body.songId);
    if (!song) throw new HttpError(404, 'Canción no encontrada', 'SONG_NOT_FOUND');
    const info = db
      .prepare('INSERT OR IGNORE INTO list_songs (list_id, song_id, added_at) VALUES (?, ?, ?)')
      .run(id, body.songId, new Date().toISOString());
    db.prepare('UPDATE lists SET updated_at = ? WHERE id = ?').run(new Date().toISOString(), id);
    const count = (
      db.prepare('SELECT COUNT(*) AS c FROM list_songs WHERE list_id = ?').get(id) as { c: number }
    ).c;
    res.json({ ok: true, added: info.changes > 0, songCount: count });
  });

  app.delete('/api/lists/:id/songs/:songId', (req, res) => {
    const user = requireUser(res);
    const id = parseIdParam(req.params.id);
    const songId = parseIdParam(req.params.songId, 'songId');
    getListForOwner(id, user);
    const info = db
      .prepare('DELETE FROM list_songs WHERE list_id = ? AND song_id = ?')
      .run(id, songId);
    db.prepare('UPDATE lists SET updated_at = ? WHERE id = ?').run(new Date().toISOString(), id);
    const count = (
      db.prepare('SELECT COUNT(*) AS c FROM list_songs WHERE list_id = ?').get(id) as { c: number }
    ).c;
    res.json({ ok: true, removed: info.changes > 0, songCount: count });
  });

  /* -------------------------------- users --------------------------------- */

  app.get('/api/users/:username', (req, res) => {
    const username = String(req.params.username ?? '').toLowerCase();
    const user = db.prepare('SELECT * FROM users WHERE username = ?').get(username) as UserRow | undefined;
    if (!user) throw new HttpError(404, 'Usuario no encontrado', 'USER_NOT_FOUND');
    const viewer = optionalAuthViewer(res);
    const isSelf = viewer !== null && viewer === user.id;

    const songRows = db
      .prepare(`${SONG_SELECT} WHERE s.user_id = ? ORDER BY s.created_at DESC, s.id DESC`)
      .all(viewer ?? 0, user.id) as SongJoinedRow[];
    const songs = songRows.map(toSongSummary);
    const totalLikesRow = db
      .prepare(
        `SELECT COALESCE(SUM((SELECT COUNT(*) FROM likes l WHERE l.song_id = s.id)), 0) AS total
         FROM songs s WHERE s.user_id = ?`,
      )
      .get(user.id) as { total: number };

    const listRows = db
      .prepare(
        `SELECT l.*, u.username, u.display_name, u.avatar_seed
         FROM lists l JOIN users u ON u.id = l.user_id
         WHERE l.user_id = ? ${isSelf ? '' : 'AND l.is_public = 1'}
         ORDER BY l.updated_at DESC, l.id DESC`,
      )
      .all(user.id) as ListRow[];

    res.json({
      user: {
        ...publicUser(user),
        totalLikes: Number(totalLikesRow.total) || 0,
        songCount: songs.length,
        isSelf,
      },
      songs,
      lists: listRows.map((r) => serializeList(r, viewer)),
    });
  });

  app.get('/api/explore', (_req, res) => {
    const viewer = optionalAuthViewer(res);
    const trendingRows = db
      .prepare(`${SONG_SELECT} ORDER BY likes DESC, s.created_at DESC, s.id DESC LIMIT 6`)
      .all(viewer ?? 0) as SongJoinedRow[];
    const newestRows = db
      .prepare(`${SONG_SELECT} ORDER BY s.created_at DESC, s.id DESC LIMIT 6`)
      .all(viewer ?? 0) as SongJoinedRow[];
    const genres = db
      .prepare('SELECT genre AS name, COUNT(*) AS count FROM songs GROUP BY genre ORDER BY count DESC, genre ASC')
      .all() as { name: string; count: number }[];
    const creators = db
      .prepare(
        `SELECT u.username, u.display_name, u.avatar_seed,
           COUNT(s.id) AS song_count,
           COALESCE(SUM((SELECT COUNT(*) FROM likes l WHERE l.song_id = s.id)), 0) AS total_likes
         FROM users u LEFT JOIN songs s ON s.user_id = u.id
         GROUP BY u.id
         HAVING song_count > 0
         ORDER BY total_likes DESC, song_count DESC, u.username ASC
         LIMIT 8`,
      )
      .all() as { username: string; display_name: string; avatar_seed: string; song_count: number; total_likes: number }[];
    res.json({
      trending: trendingRows.map(toSongSummary),
      newest: newestRows.map(toSongSummary),
      genres,
      creators: creators.map((c) => ({
        username: c.username,
        displayName: c.display_name,
        avatarSeed: c.avatar_seed,
        totalLikes: Number(c.total_likes) || 0,
        songCount: c.song_count,
      })),
    });
  });

  /* --------------------------- estáticos y SPA ---------------------------- */

  if (fs.existsSync(config.publicDir)) {
    app.use(
      express.static(config.publicDir, {
        index: false,
        fallthrough: true,
        dotfiles: 'ignore',
        setHeaders: (res) => {
          res.setHeader('X-Content-Type-Options', 'nosniff');
        },
      }),
    );
  }
  if (fs.existsSync(config.clientDir)) {
    app.use(express.static(config.clientDir, { index: false, fallthrough: true }));
  }
  const indexHtml = path.join(config.clientDir, 'index.html');
  app.use((req, res, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') return next();
    if (req.path.startsWith('/api/') || req.path === '/api') return next();
    if (fs.existsSync(indexHtml)) {
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(indexHtml);
      return;
    }
    next();
  });

  app.use((req, _res, next) => {
    next(new HttpError(404, 'Recurso no encontrado', 'NOT_FOUND'));
  });

  /* --------------------------- manejo de errores -------------------------- */

  app.use((err: unknown, _req: Request, res: Response, next: NextFunction) => {
    if (res.headersSent) {
      next(err);
      return;
    }
    if (err instanceof HttpError) {
      res.status(err.status).json({ error: err.message, code: err.code, ...(err.extra ?? {}) });
      return;
    }
    if (err instanceof SloopError) {
      res.status(err.status).json({ error: err.message, code: err.code });
      return;
    }
    if (err instanceof multer.MulterError) {
      const isSize = err.code === 'LIMIT_FILE_SIZE';
      res.status(isSize ? 413 : 400).json({
        error: isSize ? 'El archivo supera el tamaño máximo permitido' : `Subida no válida: ${err.code}`,
        code: isSize ? 'FILE_TOO_LARGE' : 'UPLOAD_ERROR',
      });
      return;
    }
    const maybeSyntax = err as { type?: string; status?: number } | null;
    if (maybeSyntax && maybeSyntax.type === 'entity.parse.failed') {
      res.status(400).json({ error: 'El cuerpo de la petición no es JSON válido', code: 'INVALID_JSON' });
      return;
    }
    if (maybeSyntax && maybeSyntax.type === 'entity.too.large') {
      res.status(413).json({ error: 'El cuerpo de la petición es demasiado grande', code: 'PAYLOAD_TOO_LARGE' });
      return;
    }
    console.error('[sloophub] error inesperado:', err);
    res.status(500).json({ error: 'Error interno del servidor', code: 'INTERNAL_ERROR' });
  });

  return {
    app,
    db,
    config,
    close: () => {
      try {
        db.close();
      } catch {
        /* ya cerrada */
      }
    },
  };
}
