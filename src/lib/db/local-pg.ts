import fs from 'node:fs';
import path from 'node:path';
import { PGlite, type Transaction } from '@electric-sql/pglite';

declare global {
  var __farmtrackPgPromise: Promise<PGlite> | undefined;
}

function resolveSupabaseFile(relativeSupabasePath: string): string {
  return path.join(process.cwd(), 'supabase', relativeSupabasePath);
}

/**
 * Buat instance PostgreSQL (PGlite) dan jalankan seluruh migrasi SQL Supabase + seed secara terkontrol.
 * Jika `dataDir` tidak diberikan, database berjalan di memori (cocok untuk pengujian otomatis terisolasi).
 */
export async function createMigratedPGlite(dataDir?: string): Promise<PGlite> {
  if (dataDir) {
    fs.mkdirSync(path.dirname(dataDir), { recursive: true });
  }
  const pg = dataDir ? new PGlite(dataDir) : new PGlite();
  await pg.waitReady;

  await pg.exec(`
    CREATE TABLE IF NOT EXISTS public._farmtrack_migrations (
      filename TEXT PRIMARY KEY,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);

  const sqlFiles: Array<{ key: string; subPath: string }> = [
    { key: 'supabase/migrations/0001_initial_schema.sql', subPath: 'migrations/0001_initial_schema.sql' },
    { key: 'supabase/migrations/0002_rls_and_storage.sql', subPath: 'migrations/0002_rls_and_storage.sql' },
    { key: 'supabase/seed.sql', subPath: 'seed.sql' },
  ];

  for (const item of sqlFiles) {
    const check = await pg.query<{ filename: string }>(
      'SELECT filename FROM public._farmtrack_migrations WHERE filename = $1',
      [item.key]
    );
    if (check.rows.length === 0) {
      const sqlContent = fs.readFileSync(resolveSupabaseFile(item.subPath), 'utf8');
      await pg.exec(sqlContent);
      await pg.query(
        'INSERT INTO public._farmtrack_migrations (filename) VALUES ($1)',
        [item.key]
      );
    }
  }

  return pg;
}

/**
 * Singleton PostgreSQL lokal untuk aplikasi Next.js ketika variabel Supabase Cloud belum tersedia.
 */
export function getLocalPg(): Promise<PGlite> {
  if (!globalThis.__farmtrackPgPromise) {
    const dir = path.join(
      /*turbopackIgnore: true*/ process.cwd(),
      process.env.FARMTRACK_LOCAL_PG_DIR?.trim() || '.data/farmtrack-pg'
    );
    globalThis.__farmtrackPgPromise = createMigratedPGlite(dir);
  }
  return globalThis.__farmtrackPgPromise;
}

/**
 * Jalankan transaksi SQL sebagai pengguna terautentikasi (`ROLE authenticated`) dengan klaim JWT `sub = userId`.
 * Ini memastikan seluruh kebijakan PostgreSQL Row Level Security (RLS) benar-benar ditegakkan oleh mesin database!
 */
export async function withRlsUser<T>(
  pg: PGlite,
  userId: string,
  callback: (tx: Transaction) => Promise<T>
): Promise<T> {
  return pg.transaction(async (tx) => {
    await tx.exec('SET LOCAL ROLE authenticated;');
    await tx.query("SELECT set_config('request.jwt.claim.sub', $1, true);", [userId]);
    return callback(tx);
  });
}
