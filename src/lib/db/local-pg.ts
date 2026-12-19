import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PGlite, type Transaction } from '@electric-sql/pglite';

declare global {
  var __farmtrackPgPromise: Promise<PGlite> | undefined;
}

/**
 * Deteksi apakah kode berjalan di lingkungan Serverless (Vercel, AWS Lambda, Netlify)
 * yang memasang direktori kode `/var/task` sebagai read-only (`EROFS`).
 */
export function isServerlessRuntime(): boolean {
  return Boolean(
    process.env.VERCEL ||
      process.env.AWS_LAMBDA_FUNCTION_NAME ||
      process.env.LAMBDA_TASK_ROOT ||
      process.env.NETLIFY
  );
}

function isDirectoryWritable(dirPath: string): boolean {
  try {
    fs.accessSync(dirPath, fs.constants.W_OK);
    return true;
  } catch {
    return false;
  }
}

/**
 * Menentukan direktori penyimpanan PostgreSQL lokal (PGlite):
 * - Pada Vercel / Serverless / filesystem read-only (`/var/task`): otomatis menggunakan `os.tmpdir()` (`/tmp/farmtrack-pg`),
 *   menghindari error `EROFS: read-only file system, mkdir '/var/task/.data'`.
 * - Jika `FARMTRACK_LOCAL_PG_DIR=memory`, berjalan sepenuhnya di memori (`undefined`).
 * - Pada mesin lokal yang writable: menggunakan `.data/farmtrack-pg`.
 */
export function resolveDefaultPgDataDir(): string | undefined {
  const customDir = process.env.FARMTRACK_LOCAL_PG_DIR?.trim();
  if (customDir === 'memory' || customDir === ':memory:') {
    return undefined;
  }

  const cwd = /*turbopackIgnore: true*/ process.cwd();
  const useTmpFallback = isServerlessRuntime() || !isDirectoryWritable(cwd);

  if (customDir) {
    if (path.isAbsolute(customDir)) {
      return customDir;
    }
    return useTmpFallback
      ? path.join(os.tmpdir(), customDir)
      : path.join(/*turbopackIgnore: true*/ cwd, customDir);
  }

  if (useTmpFallback) {
    return path.join(os.tmpdir(), 'farmtrack-pg');
  }

  return path.join(/*turbopackIgnore: true*/ cwd, '.data/farmtrack-pg');
}

function readBundledSql(
  fileKey:
    | 'supabase/migrations/0001_initial_schema.sql'
    | 'supabase/migrations/0002_rls_and_storage.sql'
    | 'supabase/migrations/0003_reference_seed_and_auth_trigger.sql'
    | 'supabase/seed.sql'
): string {
  switch (fileKey) {
    case 'supabase/migrations/0001_initial_schema.sql':
      return fs.readFileSync(
        path.join(process.cwd(), 'supabase', 'migrations', '0001_initial_schema.sql'),
        'utf8'
      );
    case 'supabase/migrations/0002_rls_and_storage.sql':
      return fs.readFileSync(
        path.join(process.cwd(), 'supabase', 'migrations', '0002_rls_and_storage.sql'),
        'utf8'
      );
    case 'supabase/migrations/0003_reference_seed_and_auth_trigger.sql':
      return fs.readFileSync(
        path.join(
          process.cwd(),
          'supabase',
          'migrations',
          '0003_reference_seed_and_auth_trigger.sql'
        ),
        'utf8'
      );
    case 'supabase/seed.sql':
      return fs.readFileSync(path.join(process.cwd(), 'supabase', 'seed.sql'), 'utf8');
  }
}

async function instantiateResilientPGlite(dataDir?: string): Promise<PGlite> {
  if (!dataDir) {
    const memPg = new PGlite();
    await memPg.waitReady;
    return memPg;
  }

  try {
    fs.mkdirSync(dataDir, { recursive: true });
    const pg = new PGlite(dataDir);
    await pg.waitReady;
    return pg;
  } catch {
    // Fallback otomatis ke PostgreSQL in-memory apabila filesystem read-only (EROFS), EACCES, atau terkunci
    const memPg = new PGlite();
    await memPg.waitReady;
    return memPg;
  }
}

/**
 * Buat instance PostgreSQL (PGlite) dan jalankan seluruh migrasi SQL Supabase + seed secara terkontrol.
 * Jika `dataDir` tidak diberikan (atau tidak dapat ditulis seperti pada filesystem read-only), otomatis berjalan aman di `/tmp` atau memori.
 */
export async function createMigratedPGlite(dataDir?: string): Promise<PGlite> {
  const pg = await instantiateResilientPGlite(dataDir);

  await pg.exec(`
    CREATE TABLE IF NOT EXISTS public._farmtrack_migrations (
      filename TEXT PRIMARY KEY,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);

  const sqlKeys = [
    'supabase/migrations/0001_initial_schema.sql',
    'supabase/migrations/0002_rls_and_storage.sql',
    'supabase/migrations/0003_reference_seed_and_auth_trigger.sql',
    'supabase/seed.sql',
  ] as const;

  for (const key of sqlKeys) {
    const check = await pg.query<{ filename: string }>(
      'SELECT filename FROM public._farmtrack_migrations WHERE filename = $1',
      [key]
    );
    if (check.rows.length === 0) {
      const sqlContent = readBundledSql(key);
      await pg.exec(sqlContent);
      await pg.query(
        'INSERT INTO public._farmtrack_migrations (filename) VALUES ($1)',
        [key]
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
    const dir = resolveDefaultPgDataDir();
    globalThis.__farmtrackPgPromise = createMigratedPGlite(dir).catch((err) => {
      globalThis.__farmtrackPgPromise = undefined;
      throw err;
    });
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
