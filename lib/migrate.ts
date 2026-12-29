import fs from 'node:fs';
import path from 'node:path';
import type { Db } from './db';

export const MIGRATION_PATH = path.join(
  process.cwd(),
  'supabase',
  'migrations',
  '0001_init.sql',
);

export function readMigrationSql(file = MIGRATION_PATH): string {
  if (!fs.existsSync(file)) {
    throw new Error(`No existe la migración ${file}`);
  }
  return fs.readFileSync(file, 'utf8');
}

/** Aplica `supabase/migrations/0001_init.sql` (idempotente). */
export async function migrate(db: Db, file = MIGRATION_PATH): Promise<void> {
  await db.exec(readMigrationSql(file));
}
