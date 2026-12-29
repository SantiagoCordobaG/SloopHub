/**
 * Autenticación propia: contraseñas con scrypt + salt, sesiones con token
 * aleatorio guardado solo como sha256 en `public.sessions`.
 * Ninguna función pública devuelve `password_hash`.
 */
import crypto from 'node:crypto';
import type { Db } from './db';

export const SESSION_COOKIE = 'sloophub_session';
export const SESSION_TTL_DAYS = 30;

const SESSION_TTL_MS = SESSION_TTL_DAYS * 24 * 60 * 60 * 1000;
const USERNAME_RE = /^[a-z0-9_]{3,24}$/;
const TOKEN_RE = /^[A-Za-z0-9_-]{43}$/;
const SCRYPT_KEYLEN = 64;
const DUMMY_SALT = '00000000000000000000000000000000';

export class AuthError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, message: string, code: string) {
    super(message);
    this.name = 'AuthError';
    this.status = status;
    this.code = code;
  }
}

export interface AuthUser {
  id: string;
  username: string;
  displayName: string;
  avatarSeed: string;
  bio: string;
  createdAt: string;
}

interface ProfileRow {
  id: string;
  username: string;
  display_name: string;
  avatar_seed: string;
  bio: string;
  created_at: Date | string;
}

const USER_COLUMNS = 'p.id::text AS id, p.username, p.display_name, p.avatar_seed, p.bio, p.created_at';

function toIso(value: Date | string): string {
  if (value instanceof Date) return value.toISOString();
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? String(value) : parsed.toISOString();
}

function mapUser(row: ProfileRow): AuthUser {
  return {
    id: row.id,
    username: row.username,
    displayName: row.display_name,
    avatarSeed: row.avatar_seed,
    bio: row.bio,
    createdAt: toIso(row.created_at),
  };
}

function scryptAsync(password: string, salt: string, keylen: number): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    crypto.scrypt(password, salt, keylen, (err, derivedKey) => {
      if (err) reject(err);
      else resolve(derivedKey);
    });
  });
}

export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = await scryptAsync(password, salt, SCRYPT_KEYLEN);
  return `scrypt$${salt}$${hash.toString('hex')}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const parts = typeof stored === 'string' ? stored.split('$') : [];
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const salt = parts[1] ?? '';
  const expectedHex = parts[2] ?? '';
  if (!/^[0-9a-f]{32,}$/i.test(salt) || !/^[0-9a-f]{64,}$/i.test(expectedHex)) return false;
  if (expectedHex.length % 2 !== 0) return false;
  const expected = Buffer.from(expectedHex, 'hex');
  if (expected.length === 0) return false;
  const actual = await scryptAsync(password, salt, expected.length);
  if (actual.length !== expected.length) return false;
  return crypto.timingSafeEqual(actual, expected);
}

export function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export interface RegisterInput {
  username: string;
  displayName: string;
  password: string;
}

export async function registerUser(db: Db, input: RegisterInput): Promise<AuthUser> {
  const rawUsername = typeof input.username === 'string' ? input.username : '';
  const username = rawUsername.trim();
  if (!USERNAME_RE.test(username)) {
    throw new AuthError(
      422,
      'El usuario debe tener entre 3 y 24 caracteres: minúsculas, números o guion bajo (a-z, 0-9, _)',
      'INVALID_USERNAME',
    );
  }

  const rawDisplayName = typeof input.displayName === 'string' ? input.displayName : '';
  const displayName = rawDisplayName.trim();
  const displayNameLength = Array.from(displayName).length;
  if (displayNameLength < 1 || displayNameLength > 40) {
    throw new AuthError(
      422,
      'El nombre visible es obligatorio y debe tener entre 1 y 40 caracteres',
      'INVALID_DISPLAY_NAME',
    );
  }

  const password = typeof input.password === 'string' ? input.password : '';
  if (password.length < 8 || password.length > 200) {
    throw new AuthError(
      422,
      'La contraseña debe tener entre 8 y 200 caracteres',
      'INVALID_PASSWORD',
    );
  }

  const passwordHash = await hashPassword(password);
  const id = crypto.randomUUID();

  try {
    return await db.transaction(async (tx) => {
      const existing = await tx.one<{ id: string }>(
        'SELECT id::text AS id FROM public.profiles WHERE username = $1',
        [username],
      );
      if (existing) {
        throw new AuthError(409, 'Ese nombre de usuario ya está en uso', 'USERNAME_TAKEN');
      }
      await tx.query(
        `INSERT INTO public.profiles (id, username, display_name, avatar_seed, bio)
         VALUES ($1, $2, $3, $4, $5)`,
        [id, username, displayName, username, ''],
      );
      await tx.query(
        'INSERT INTO public.user_credentials (user_id, password_hash) VALUES ($1, $2)',
        [id, passwordHash],
      );
      const row = await tx.one<ProfileRow>(
        `SELECT ${USER_COLUMNS} FROM public.profiles p WHERE p.id = $1`,
        [id],
      );
      if (!row) throw new Error('No se pudo crear el perfil');
      return mapUser(row);
    });
  } catch (err) {
    if (err instanceof AuthError) throw err;
    if (isUniqueViolation(err)) {
      throw new AuthError(409, 'Ese nombre de usuario ya está en uso', 'USERNAME_TAKEN');
    }
    throw err;
  }
}

function isUniqueViolation(err: unknown): boolean {
  return (
    typeof err === 'object' &&
    err !== null &&
    'code' in err &&
    (err as { code?: unknown }).code === '23505'
  );
}

async function dummyScrypt(password: string): Promise<void> {
  // Mismo coste que una verificación real para no filtrar si el usuario existe.
  await scryptAsync(password.slice(0, 200), DUMMY_SALT, SCRYPT_KEYLEN);
}

export async function loginUser(
  db: Db,
  input: { username: string; password: string },
): Promise<AuthUser> {
  const username = typeof input.username === 'string' ? input.username.trim() : '';
  const password = typeof input.password === 'string' ? input.password : '';
  const invalid = (): AuthError =>
    new AuthError(401, 'Usuario o contraseña incorrectos', 'INVALID_CREDENTIALS');

  if (!USERNAME_RE.test(username) || password.length < 1 || password.length > 200) {
    await dummyScrypt(password);
    throw invalid();
  }

  const row = await db.one<ProfileRow & { password_hash: string }>(
    `SELECT ${USER_COLUMNS}, c.password_hash
       FROM public.profiles p
       JOIN public.user_credentials c ON c.user_id = p.id
      WHERE p.username = $1`,
    [username],
  );
  if (!row) {
    await dummyScrypt(password);
    throw invalid();
  }

  const ok = await verifyPassword(password, row.password_hash);
  if (!ok) throw invalid();
  return mapUser(row);
}

export interface CreatedSession {
  token: string;
  expiresAt: string;
}

export async function createSession(db: Db, userId: string): Promise<CreatedSession> {
  const token = crypto.randomBytes(32).toString('base64url');
  const tokenHash = hashToken(token);
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS).toISOString();

  await db.query('DELETE FROM public.sessions WHERE expires_at <= now()');
  await db.query(
    `INSERT INTO public.sessions (token_hash, user_id, expires_at)
     VALUES ($1, $2, $3)`,
    [tokenHash, userId, expiresAt],
  );
  return { token, expiresAt };
}

export async function findSessionUser(
  db: Db,
  token: string | null | undefined,
): Promise<AuthUser | null> {
  if (typeof token !== 'string' || !TOKEN_RE.test(token)) return null;
  const tokenHash = hashToken(token);

  const row = await db.one<ProfileRow & { expired: boolean }>(
    `SELECT ${USER_COLUMNS}, (s.expires_at <= now()) AS expired
       FROM public.sessions s
       JOIN public.profiles p ON p.id = s.user_id
      WHERE s.token_hash = $1`,
    [tokenHash],
  );
  if (!row) return null;
  if (row.expired) {
    await db.query('DELETE FROM public.sessions WHERE token_hash = $1', [tokenHash]);
    return null;
  }
  return mapUser(row);
}

export async function destroySession(db: Db, token: string | null | undefined): Promise<void> {
  if (typeof token !== 'string' || !TOKEN_RE.test(token)) return;
  await db.query('DELETE FROM public.sessions WHERE token_hash = $1', [hashToken(token)]);
}

export function getSessionToken(request: Request): string | null {
  const header = request.headers.get('cookie');
  if (!header) return null;
  for (const part of header.split(';')) {
    const eq = part.indexOf('=');
    if (eq === -1) continue;
    const name = part.slice(0, eq).trim();
    if (name !== SESSION_COOKIE) continue;
    let value = part.slice(eq + 1).trim();
    if (value.length >= 2 && value.startsWith('"') && value.endsWith('"')) {
      value = value.slice(1, -1);
    }
    try {
      value = decodeURIComponent(value);
    } catch {
      /* valor literal no codificado */
    }
    return value.length > 0 ? value : null;
  }
  return null;
}

export function shouldUseSecureCookie(
  env: Record<string, string | undefined> = process.env,
): boolean {
  if (env.COOKIE_SECURE === 'true') return true;
  if (env.COOKIE_SECURE === 'false') return false;
  return env.NODE_ENV === 'production';
}

export function buildSessionCookie(token: string, secure: boolean): string {
  const parts = [
    `${SESSION_COOKIE}=${token}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${SESSION_TTL_DAYS * 24 * 60 * 60}`,
  ];
  if (secure) parts.push('Secure');
  return parts.join('; ');
}

export function buildClearSessionCookie(secure: boolean): string {
  const parts = [`${SESSION_COOKIE}=`, 'Path=/', 'HttpOnly', 'SameSite=Lax', 'Max-Age=0'];
  if (secure) parts.push('Secure');
  return parts.join('; ');
}
