/**
 * Scripts de base de datos:
 *
 *   npm run db:migrate  aplica supabase/migrations/0001_init.sql
 *   npm run db:seed     trunca y siembra los datos demo
 *   npm run db:reset    (solo PGlite local) borra data/pglite, migra y siembra
 *
 * Con DATABASE_URL definida se usa PostgreSQL (postgres.js); sin ella, PGlite
 * persistente en data/pglite. `db:reset` se niega a borrar una BD remota.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createDb } from '../lib/db';
import { migrate } from '../lib/migrate';
import { countRows } from '../lib/counts';
import { seedDatabase } from '../lib/seed';

// Los scripts tsx no cargan .env.local como Next.js: hacemos lo mismo aquí
// (las variables ya exportadas en el shell tienen prioridad).
for (const envFile of ['.env.local', '.env']) {
  if (fs.existsSync(envFile) && typeof process.loadEnvFile === 'function') {
    try {
      process.loadEnvFile(envFile);
    } catch {
      /* archivo de entorno ilegible: se usan las variables del shell */
    }
  }
}

function pgliteDir(): string {
  return path.join(process.cwd(), 'data', 'pglite');
}

function printCounts(counts: Awaited<ReturnType<typeof countRows>>): void {
  console.log(
    `[db] perfiles: ${counts.profiles} · canciones: ${counts.songs} · likes: ${counts.likes} · listas: ${counts.lists} (públicas: ${counts.publicLists}) · canciones en listas: ${counts.listSongs}`,
  );
}

async function main(): Promise<void> {
  const command = process.argv[2];
  const hasRemote = (process.env.DATABASE_URL ?? '').trim() !== '';

  if (command === 'reset') {
    if (hasRemote) {
      throw new Error('db:reset solo está permitido con PGlite local; DATABASE_URL está definida.');
    }
    fs.rmSync(pgliteDir(), { recursive: true, force: true });
    fs.rmSync(path.join(process.cwd(), 'data', 'uploads'), { recursive: true, force: true });
    const db = await createDb({ url: '' });
    try {
      await migrate(db);
      const counts = await seedDatabase(db);
      console.log(`[db] PGlite recreado en ${pgliteDir()}`);
      printCounts(counts);
    } finally {
      await db.close();
    }
    return;
  }

  if (command === 'migrate') {
    const db = await createDb();
    try {
      await migrate(db);
      console.log(`[db] migración aplicada (${hasRemote ? 'PostgreSQL' : 'PGlite'})`);
    } finally {
      await db.close();
    }
    return;
  }

  if (command === 'seed') {
    const db = await createDb();
    try {
      const counts = await seedDatabase(db);
      console.log(`[db] datos demo sembrados (${hasRemote ? 'PostgreSQL' : 'PGlite'})`);
      printCounts(counts);
    } finally {
      await db.close();
    }
    return;
  }

  throw new Error(`Uso: tsx scripts/db.ts <migrate|seed|reset>`);
}

main().catch((err: unknown) => {
  console.error('[db] error:', err instanceof Error ? err.message : err);
  process.exit(1);
});
