/**
 * Acceso a datos: PostgreSQL (postgres.js) si hay `DATABASE_URL`; si no,
 * PGlite persistente en `data/pglite` (o en memoria para tests).
 *
 * PGlite y postgres se cargan dinámicamente: el build de Next.js nunca toca
 * una base de datos y no importa PGlite cuando `DATABASE_URL` está definida.
 */
import fs from 'node:fs';
import path from 'node:path';

export interface Db {
  /** Consulta parametrizada con marcadores `$1`, `$2`… Devuelve las filas. */
  query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T[]>;
  /** Primera fila o `null`. */
  one<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T | null>;
  /** SQL sin parámetros (migraciones, TRUNCATE, varias sentencias). */
  exec(sql: string): Promise<void>;
  /** Ejecuta `fn` dentro de una transacción; `tx` comparte la conexión. */
  transaction<T>(fn: (tx: Db) => Promise<T>): Promise<T>;
  close(): Promise<void>;
}

export interface DbOptions {
  /** Sobrescribe `DATABASE_URL`. Cadena vacía fuerza PGlite. */
  url?: string;
  /** Directorio de PGlite (`:memory:` para memoria). */
  pgliteDir?: string;
}

function isLocalUrl(url: string): boolean {
  return /(^|[@/])(localhost|127\.0\.0\.1)(:|\/|$)/i.test(url);
}

function wrapPostgres(sql: unknown, tx?: unknown): Db {
  // postgres.js expone la misma API en la conexión y en la transacción.
  const client = (tx ?? sql) as {
    unsafe: (query: string, params?: unknown[]) => Promise<unknown>;
  };
  const query = async <T>(text: string, params: unknown[] = []): Promise<T[]> => {
    const rows = (await client.unsafe(text, params)) as T[];
    return Array.isArray(rows) ? rows : [];
  };
  return {
    query,
    async one<T>(text: string, params?: unknown[]): Promise<T | null> {
      const rows = await query<T>(text, params);
      return rows[0] ?? null;
    },
    async exec(text: string): Promise<void> {
      await client.unsafe(text);
    },
    async transaction<T>(fn: (inner: Db) => Promise<T>): Promise<T> {
      if (tx) return fn(wrapPostgres(sql, tx));
      const begin = (sql as { begin: (cb: (t: unknown) => Promise<T>) => Promise<T> }).begin;
      return begin.call(sql, (t) => fn(wrapPostgres(sql, t)));
    },
    async close(): Promise<void> {
      if (tx) return;
      const end = (sql as { end?: (opts?: { timeout?: number }) => Promise<void> }).end;
      if (end) await end.call(sql, { timeout: 5 });
    },
  };
}

function wrapPglite(pg: unknown, tx?: unknown): Db {
  const client = (tx ?? pg) as {
    query: (text: string, params?: unknown[]) => Promise<{ rows: unknown[] }>;
  };
  const query = async <T>(text: string, params: unknown[] = []): Promise<T[]> => {
    const res = await client.query(text, params);
    return res.rows as T[];
  };
  return {
    query,
    async one<T>(text: string, params?: unknown[]): Promise<T | null> {
      const rows = await query<T>(text, params);
      return rows[0] ?? null;
    },
    async exec(text: string): Promise<void> {
      if (tx) {
        await client.query(text);
        return;
      }
      await (pg as { exec: (sql: string) => Promise<unknown> }).exec(text);
    },
    async transaction<T>(fn: (inner: Db) => Promise<T>): Promise<T> {
      if (tx) return fn(wrapPglite(pg, tx));
      const run = (pg as { transaction: (cb: (t: unknown) => Promise<T>) => Promise<T> })
        .transaction;
      return run.call(pg, (t) => fn(wrapPglite(pg, t)));
    },
    async close(): Promise<void> {
      if (tx) return;
      await (pg as { close: () => Promise<void> }).close();
    },
  };
}

/** Crea una conexión nueva (no cacheada). Útil en scripts y tests. */
export async function createDb(options: DbOptions = {}): Promise<Db> {
  const url = options.url ?? process.env.DATABASE_URL ?? '';
  if (url.trim() !== '') {
    const { default: postgres } = await import('postgres');
    const sql = postgres(url, {
      prepare: false,
      max: 1,
      // Supavisor en modo transacción (6543) no soporta pipelining: con el valor
      // por defecto (100) las consultas concurrentes se cuelgan. Con 1 se envía
      // una consulta cada vez; `max_pipeline: 0` rompe `sql.begin()` (bug conocido).
      max_pipeline: 1,
      idle_timeout: 20,
      connect_timeout: 10,
      ssl: isLocalUrl(url) ? false : 'require',
    });
    return wrapPostgres(sql);
  }

  const dir = options.pgliteDir ?? path.join(process.cwd(), 'data', 'pglite');
  if (dir !== ':memory:') fs.mkdirSync(dir, { recursive: true });
  const { PGlite } = await import('@electric-sql/pglite');
  const pg = dir === ':memory:' ? new PGlite() : new PGlite(dir);
  await pg.waitReady;
  return wrapPglite(pg);
}

/** Atajo para tests y scripts: PGlite en memoria o en un directorio. */
export function createPgliteDb(dir = ':memory:'): Promise<Db> {
  return createDb({ url: '', pgliteDir: dir });
}

/** Conexión de la app, cacheada en `globalThis` para sobrevivir al HMR de dev. */
export async function getDb(): Promise<Db> {
  const g = globalThis as typeof globalThis & { __sloophubDb?: Promise<Db> };
  if (!g.__sloophubDb) {
    g.__sloophubDb = createDb().catch((err: unknown) => {
      g.__sloophubDb = undefined;
      throw err;
    });
  }
  return g.__sloophubDb;
}
