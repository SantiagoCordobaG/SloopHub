import fs from 'node:fs';
import path from 'node:path';
import type { Db } from './db';

export const MIGRATIONS_DIR = path.join(process.cwd(), 'supabase', 'migrations');

export const MIGRATION_PATH = path.join(MIGRATIONS_DIR, '0001_init.sql');

export function readMigrationSql(file = MIGRATION_PATH): string {
  if (!fs.existsSync(file)) {
    throw new Error(`No existe la migración ${file}`);
  }
  return fs.readFileSync(file, 'utf8');
}

/** Lista las migraciones `supabase/migrations/*.sql` en orden alfabético. */
export function listMigrationFiles(dir = MIGRATIONS_DIR): string[] {
  if (!fs.existsSync(dir)) {
    throw new Error(`No existe el directorio de migraciones ${dir}`);
  }
  return fs
    .readdirSync(dir)
    .filter((name) => name.endsWith('.sql'))
    .sort()
    .map((name) => path.join(dir, name));
}

function isUndefinedColumnError(err: unknown): boolean {
  return (
    typeof err === 'object' &&
    err !== null &&
    'code' in err &&
    (err as { code?: unknown }).code === '42703'
  );
}

/**
 * 0001 es histórica e idempotente salvo su índice parcial sobre una columna
 * que la migración 0004 elimina: al re-aplicarla, si esa columna ya no existe,
 * se omite el `CREATE INDEX ... WHERE` de `public.songs` y se reintenta.
 */
async function applyMigration(db: Db, migration: string, sql: string): Promise<void> {
  try {
    await db.exec(sql);
  } catch (err) {
    if (!isUndefinedColumnError(err) || !migration.endsWith('0001_init.sql')) throw err;
    const withoutLegacyIndexes = sql.replace(
      /CREATE INDEX IF NOT EXISTS [^;]*ON public\.songs[^;]*WHERE[^;]*;/gi,
      '',
    );
    if (withoutLegacyIndexes === sql) throw err;
    await db.exec(withoutLegacyIndexes);
  }
}

/**
 * Aplica las migraciones de forma idempotente. Sin `file` aplica todos los
 * `supabase/migrations/*.sql` en orden alfabético; con `file`, solo ese.
 */
export async function migrate(db: Db, file?: string): Promise<void> {
  const files = file ? [file] : listMigrationFiles();
  for (const migration of files) {
    await applyMigration(db, migration, readMigrationSql(migration));
  }
}
