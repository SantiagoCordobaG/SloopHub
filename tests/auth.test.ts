import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { createPgliteDb, type Db } from '../lib/db';
import { listMigrationFiles, migrate } from '../lib/migrate';
import {
  AuthError,
  SESSION_COOKIE,
  SESSION_TTL_DAYS,
  buildSessionCookie,
  createSession,
  destroySession,
  findSessionUser,
  getSessionToken,
  hashPassword,
  hashToken,
  loginUser,
  registerUser,
  shouldUseSecureCookie,
  verifyPassword,
} from '../lib/auth';
import { createDbRateLimiter } from '../lib/rate-limit';
import { isSameOrigin } from '../lib/http';

let db: Db;

before(async () => {
  db = await createPgliteDb(':memory:');
  await migrate(db);
  // Idempotente: re-aplicar todas las migraciones no debe fallar.
  await migrate(db);
});

after(async () => {
  await db.close();
});

async function expectAuthError(
  promise: Promise<unknown>,
  status: number,
  code: string,
): Promise<AuthError> {
  try {
    await promise;
  } catch (err) {
    assert.ok(err instanceof AuthError, `esperaba AuthError, recibí ${String(err)}`);
    assert.equal(err.status, status);
    assert.equal(err.code, code);
    return err;
  }
  assert.fail('se esperaba un AuthError');
}

test('migraciones: orden alfabético e idempotencia', async () => {
  const files = listMigrationFiles();
  assert.equal(files.length >= 2, true);
  assert.ok(files[0]?.endsWith('0001_init.sql'));
  assert.ok(files.some((f) => f.endsWith('0002_auth_upload.sql')));
  assert.deepEqual(files, [...files].sort());
});

test('migración 0002: user_credentials y sessions con RLS y 0 políticas; songs.file_sha256', async () => {
  const tables = await db.query<{ relname: string; relrowsecurity: boolean }>(
    `SELECT c.relname, c.relrowsecurity
       FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public' AND c.relkind = 'r'
        AND c.relname IN ('user_credentials', 'sessions')
      ORDER BY c.relname`,
  );
  assert.equal(tables.length, 2);
  assert.ok(tables.every((t) => t.relrowsecurity));

  const policies = await db.query<{ tablename: string }>(
    `SELECT tablename FROM pg_policies
      WHERE schemaname = 'public' AND tablename IN ('user_credentials', 'sessions')`,
  );
  assert.equal(policies.length, 0);

  const column = await db.one<{ data_type: string }>(
    `SELECT data_type FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'songs' AND column_name = 'file_sha256'`,
  );
  assert.equal(column?.data_type, 'text');

  const indexes = await db.query<{ indexname: string }>(
    `SELECT indexname FROM pg_indexes
      WHERE schemaname = 'public' AND tablename = 'sessions' ORDER BY indexname`,
  );
  const names = indexes.map((i) => i.indexname);
  assert.ok(names.includes('idx_sessions_user'));
  assert.ok(names.includes('idx_sessions_expires'));
});

test('hashPassword/verifyPassword: scrypt con salt, formato y comparación', async () => {
  const hash = await hashPassword('contraseña-segura');
  assert.match(hash, /^scrypt\$[0-9a-f]{32}\$[0-9a-f]{128}$/);
  assert.equal(hash.includes('contraseña-segura'), false);
  assert.equal(await verifyPassword('contraseña-segura', hash), true);
  assert.equal(await verifyPassword('otra-cosa', hash), false);
  const hash2 = await hashPassword('contraseña-segura');
  assert.notEqual(hash, hash2);
  assert.equal(await verifyPassword('contraseña-segura', 'basura'), false);
});

test('registro válido crea profile + credential sin exponer el hash', async () => {
  const user = await registerUser(db, {
    username: 'nuevo_user',
    displayName: '  Nueva Usuaria  ',
    password: 'clave-segura-1',
  });
  assert.match(user.id, /^[0-9a-f-]{36}$/);
  assert.equal(user.username, 'nuevo_user');
  assert.equal(user.displayName, 'Nueva Usuaria');
  assert.equal(user.avatarSeed, 'nuevo_user');
  assert.equal(user.bio, '');
  assert.equal(Number.isNaN(Date.parse(user.createdAt)), false);
  assert.equal(user.createdAt.endsWith('Z'), true);
  assert.equal('passwordHash' in user, false);
  assert.equal('password_hash' in user, false);

  const cred = await db.one<{ password_hash: string }>(
    'SELECT password_hash FROM public.user_credentials WHERE user_id = $1',
    [user.id],
  );
  assert.ok(cred);
  assert.ok(cred.password_hash.startsWith('scrypt$'));
  assert.equal(cred.password_hash.includes('clave-segura-1'), false);

  // Un segundo registro no reutiliza el id.
  const other = await registerUser(db, {
    username: 'otro_user',
    displayName: 'Otro',
    password: 'clave-segura-2',
  });
  assert.notEqual(other.id, user.id);
});

test('registro: username duplicado → 409 USERNAME_TAKEN', async () => {
  await expectAuthError(
    registerUser(db, { username: 'nuevo_user', displayName: 'Otro', password: 'clave-segura-2' }),
    409,
    'USERNAME_TAKEN',
  );
});

test('registro: validaciones 422 de username, displayName y password', async () => {
  await expectAuthError(
    registerUser(db, { username: 'Mayus', displayName: 'X', password: 'clave-segura-1' }),
    422,
    'INVALID_USERNAME',
  );
  await expectAuthError(
    registerUser(db, { username: 'con espacio', displayName: 'X', password: 'clave-segura-1' }),
    422,
    'INVALID_USERNAME',
  );
  await expectAuthError(
    registerUser(db, { username: 'ab', displayName: 'X', password: 'clave-segura-1' }),
    422,
    'INVALID_USERNAME',
  );
  await expectAuthError(
    registerUser(db, { username: 'valido_1', displayName: '   ', password: 'clave-segura-1' }),
    422,
    'INVALID_DISPLAY_NAME',
  );
  await expectAuthError(
    registerUser(db, {
      username: 'valido_1',
      displayName: 'x'.repeat(41),
      password: 'clave-segura-1',
    }),
    422,
    'INVALID_DISPLAY_NAME',
  );
  await expectAuthError(
    registerUser(db, { username: 'valido_1', displayName: 'Válido', password: 'corta' }),
    422,
    'INVALID_PASSWORD',
  );
  await expectAuthError(
    registerUser(db, {
      username: 'valido_1',
      displayName: 'Válido',
      password: 'x'.repeat(201),
    }),
    422,
    'INVALID_PASSWORD',
  );
  // Nada de lo anterior debe haber dejado filas.
  const row = await db.one<{ id: string }>(
    'SELECT id::text AS id FROM public.profiles WHERE username = $1',
    ['valido_1'],
  );
  assert.equal(row, null);
});

test('login: correcto, contraseña incorrecta e inexistente → mismo 401 genérico', async () => {
  const user = await loginUser(db, { username: 'nuevo_user', password: 'clave-segura-1' });
  assert.equal(user.username, 'nuevo_user');
  assert.equal('password_hash' in user, false);
  assert.equal('passwordHash' in user, false);

  const wrong = await expectAuthError(
    loginUser(db, { username: 'nuevo_user', password: 'equivocada-1' }),
    401,
    'INVALID_CREDENTIALS',
  );
  assert.equal(wrong.message, 'Usuario o contraseña incorrectos');

  const missing = await expectAuthError(
    loginUser(db, { username: 'no_existe', password: 'clave-segura-1' }),
    401,
    'INVALID_CREDENTIALS',
  );
  assert.equal(missing.message, wrong.message);

  const malformed = await expectAuthError(
    loginUser(db, { username: 'NO VÁLIDO', password: 'clave-segura-1' }),
    401,
    'INVALID_CREDENTIALS',
  );
  assert.equal(malformed.message, wrong.message);
});

test('sesión: token no se guarda en claro; sha256; findSessionUser sin hash', async () => {
  const user = await loginUser(db, { username: 'nuevo_user', password: 'clave-segura-1' });
  const session = await createSession(db, user.id);
  assert.equal(typeof session.token, 'string');
  assert.equal(session.token.length, 43);
  assert.ok(Date.parse(session.expiresAt) > Date.now() + (SESSION_TTL_DAYS - 1) * 86400000);

  const rows = await db.query<{ token_hash: string; user_id: string }>(
    'SELECT token_hash, user_id::text AS user_id FROM public.sessions WHERE user_id = $1',
    [user.id],
  );
  assert.equal(rows.length, 1);
  const stored = rows[0]!;
  assert.notEqual(stored.token_hash, session.token);
  assert.equal(stored.token_hash, hashToken(session.token));
  assert.match(stored.token_hash, /^[0-9a-f]{64}$/);

  const found = await findSessionUser(db, session.token);
  assert.ok(found);
  assert.deepEqual(found, user);
  assert.equal('password_hash' in found, false);
  assert.equal(JSON.stringify(found).includes('scrypt$'), false);

  assert.equal(await findSessionUser(db, 'token-invalido'), null);
  assert.equal(await findSessionUser(db, null), null);
});

test('sesión expirada: findSessionUser devuelve null y borra la fila', async () => {
  const user = await loginUser(db, { username: 'nuevo_user', password: 'clave-segura-1' });
  const session = await createSession(db, user.id);
  const tokenHash = hashToken(session.token);
  await db.query(
    `UPDATE public.sessions SET expires_at = $1 WHERE token_hash = $2`,
    [new Date(Date.now() - 60_000).toISOString(), tokenHash],
  );
  assert.equal(await findSessionUser(db, session.token), null);
  const row = await db.one<{ token_hash: string }>(
    'SELECT token_hash FROM public.sessions WHERE token_hash = $1',
    [tokenHash],
  );
  assert.equal(row, null);
});

test('destroySession invalida el token y createSession limpia expiradas', async () => {
  const user = await loginUser(db, { username: 'nuevo_user', password: 'clave-segura-1' });
  const session = await createSession(db, user.id);
  assert.ok(await findSessionUser(db, session.token));
  await destroySession(db, session.token);
  assert.equal(await findSessionUser(db, session.token), null);

  // Sesión antigua expirada: createSession la poda.
  const expired = await createSession(db, user.id);
  await db.query(
    `UPDATE public.sessions SET expires_at = $1 WHERE token_hash = $2`,
    [new Date(Date.now() - 60_000).toISOString(), hashToken(expired.token)],
  );
  await createSession(db, user.id);
  const stale = await db.one<{ token_hash: string }>(
    'SELECT token_hash FROM public.sessions WHERE token_hash = $1',
    [hashToken(expired.token)],
  );
  assert.equal(stale, null);
});

test('getSessionToken parsea la cabecera cookie y las cookies construidas', () => {
  const token = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQ';
  const req = new Request('http://localhost/api/auth/me', {
    headers: { cookie: `otra=1; ${SESSION_COOKIE}=${token}; extra=2` },
  });
  assert.equal(getSessionToken(req), token);
  assert.equal(getSessionToken(new Request('http://localhost/')), null);
  assert.equal(
    getSessionToken(new Request('http://localhost/', { headers: { cookie: 'otra=1' } })),
    null,
  );

  const cookie = buildSessionCookie(token, true);
  assert.ok(cookie.startsWith(`${SESSION_COOKIE}=${token};`));
  assert.ok(cookie.includes('HttpOnly'));
  assert.ok(cookie.includes('SameSite=Lax'));
  assert.ok(cookie.includes('Path=/'));
  assert.ok(cookie.includes(`Max-Age=${SESSION_TTL_DAYS * 86400}`));
  assert.ok(cookie.includes('Secure'));
  assert.equal(buildSessionCookie(token, false).includes('Secure'), false);
});

test('shouldUseSecureCookie según COOKIE_SECURE y NODE_ENV', () => {
  assert.equal(shouldUseSecureCookie({ NODE_ENV: 'development' }), false);
  assert.equal(shouldUseSecureCookie({ NODE_ENV: 'production' }), true);
  assert.equal(shouldUseSecureCookie({ NODE_ENV: 'production', COOKIE_SECURE: 'false' }), false);
  assert.equal(shouldUseSecureCookie({ NODE_ENV: 'development', COOKIE_SECURE: 'true' }), true);
  assert.equal(shouldUseSecureCookie({ NODE_ENV: 'production', COOKIE_SECURE: 'true' }), true);
  assert.equal(shouldUseSecureCookie({}), false);
});

test('migración 0003: rate_limits con RLS e índice; songs.storage_bytes bigint', async () => {
  const table = await db.one<{ relrowsecurity: boolean }>(
    `SELECT c.relrowsecurity
       FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public' AND c.relname = 'rate_limits'`,
  );
  assert.equal(table?.relrowsecurity, true);

  const policies = await db.query<{ tablename: string }>(
    `SELECT tablename FROM pg_policies
      WHERE schemaname = 'public' AND tablename = 'rate_limits'`,
  );
  assert.equal(policies.length, 0);

  const index = await db.one<{ indexname: string }>(
    `SELECT indexname FROM pg_indexes
      WHERE schemaname = 'public' AND tablename = 'rate_limits' AND indexname = 'idx_rate_limits_reset_at'`,
  );
  assert.ok(index);

  const column = await db.one<{ data_type: string; is_nullable: string; column_default: string | null }>(
    `SELECT data_type, is_nullable, column_default FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'songs' AND column_name = 'storage_bytes'`,
  );
  assert.equal(column?.data_type, 'bigint');
  assert.equal(column?.is_nullable, 'NO');
  assert.equal(column?.column_default, '0');
});

test('rate limiter BD: permite hasta el límite, bloquea y se reinicia con el reloj inyectado', async () => {
  let current = 1_000_000;
  const limiter = createDbRateLimiter(db, {
    limit: 3,
    windowMs: 60_000,
    now: () => current,
  });
  for (let i = 0; i < 3; i += 1) {
    const res = await limiter.check('rl:basic:a');
    assert.equal(res.allowed, true);
    assert.equal(res.retryAfterSec, 0);
  }
  const blocked = await limiter.check('rl:basic:a');
  assert.equal(blocked.allowed, false);
  assert.ok(blocked.retryAfterSec > 0);

  // Otra clave no se ve afectada.
  assert.equal((await limiter.check('rl:basic:b')).allowed, true);

  current += 60_001;
  const afterWindow = await limiter.check('rl:basic:a');
  assert.equal(afterWindow.allowed, true);
  assert.equal(afterWindow.retryAfterSec, 0);
});

test('rate limiter BD: dos limiters sobre la misma BD comparten contador', async () => {
  const now = () => 2_000_000;
  const a = createDbRateLimiter(db, { limit: 2, windowMs: 60_000, now });
  const b = createDbRateLimiter(db, { limit: 2, windowMs: 60_000, now });
  assert.equal((await a.check('rl:shared')).allowed, true);
  assert.equal((await b.check('rl:shared')).allowed, true);
  assert.equal((await a.check('rl:shared')).allowed, false);
  const blocked = await b.check('rl:shared');
  assert.equal(blocked.allowed, false);
  assert.ok(blocked.retryAfterSec > 0);
});

test('rate limiter BD: poda claves expiradas', async () => {
  let current = 5_000_000;
  const limiter = createDbRateLimiter(db, { limit: 5, windowMs: 1000, now: () => current });
  await limiter.check('rl:prune:k1');
  await limiter.check('rl:prune:k2');
  current += 1001;
  await limiter.check('rl:prune:k3');
  const rows = await db.query<{ key: string }>(
    `SELECT key FROM public.rate_limits WHERE key LIKE 'rl:prune:%' ORDER BY key`,
  );
  assert.deepEqual(rows.map((r) => r.key), ['rl:prune:k3']);
});

test('isSameOrigin: sin Origin permite; con Origin compara host', () => {
  assert.equal(isSameOrigin(new Request('http://localhost:3000/api/x')), true);
  assert.equal(
    isSameOrigin(
      new Request('http://localhost:3000/api/x', { headers: { origin: 'http://localhost:3000' } }),
    ),
    true,
  );
  assert.equal(
    isSameOrigin(
      new Request('http://localhost:3000/api/x', {
        headers: { origin: 'http://evil.example', host: 'localhost:3000' },
      }),
    ),
    false,
  );
  assert.equal(
    isSameOrigin(
      new Request('http://localhost:3000/api/x', {
        headers: { origin: 'https://app.example', 'x-forwarded-host': 'app.example, proxy' },
      }),
    ),
    true,
  );
  assert.equal(
    isSameOrigin(
      new Request('http://localhost:3000/api/x', { headers: { origin: 'null' } }),
    ),
    false,
  );
});
