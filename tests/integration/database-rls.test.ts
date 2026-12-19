import os from 'node:os';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { PGlite } from '@electric-sql/pglite';
import { createMigratedPGlite, resolveDefaultPgDataDir, withRlsUser } from '@/lib/db/local-pg';

const USER_OWNER_FARM1 = '20000000-0000-4000-8000-000000000001'; // Budi - Owner Farm 1 (Maros)
const USER_OPERATOR_FARM1 = '20000000-0000-4000-8000-000000000003'; // Rahmat - Operator Farm 1
const USER_VIEWER_FARM1 = '20000000-0000-4000-8000-000000000005'; // Nadira - Viewer Farm 1
const USER_OWNER_FARM2 = '20000000-0000-4000-8000-000000000006'; // Hasan - Owner Farm 2 (Gowa)

const FARM_1_MAROS = '30000000-0000-4000-8000-000000000001';
const FARM_2_GOWA = '30000000-0000-4000-8000-000000000002';
const BROILER_GROUP_FARM1 = '35000000-0000-4000-8000-000000000001';
const DAIRY_COW_FARM1 = '36000000-0000-4000-8000-000000000001';

describe('Database Schema, Constraints, Seed & Row Level Security (RLS)', () => {
  let pg: PGlite;

  beforeAll(async () => {
    pg = await createMigratedPGlite();
  });

  afterAll(async () => {
    await pg.close();
  });

  it('membuat seluruh 40 tabel utama dengan RLS aktif', async () => {
    const res = await pg.query<{ tablename: string; rowsecurity: boolean }>(`
      SELECT tablename, rowsecurity
      FROM pg_tables
      WHERE schemaname = 'public'
        AND tablename <> '_farmtrack_migrations'
      ORDER BY tablename
    `);

    expect(res.rows.length).toBe(40);
    for (const row of res.rows) {
      expect(row.rowsecurity, `RLS harus aktif pada tabel ${row.tablename}`).toBe(true);
    }
  });

  it('memuat seed data 13 spesies dari 3 kelompok ternak serta menandai peternakan contoh dengan is_demo = TRUE', async () => {
    const speciesRes = await pg.query<{ livestock_group: string; total: string }>(`
      SELECT livestock_group, COUNT(*)::text AS total
      FROM public.species
      GROUP BY livestock_group
      ORDER BY livestock_group
    `);
    expect(speciesRes.rows).toEqual([
      { livestock_group: 'avian', total: '6' },
      { livestock_group: 'monogastric', total: '2' },
      { livestock_group: 'ruminant', total: '5' },
    ]);

    const demoFarms = await pg.query<{ code: string; is_demo: boolean }>(
      'SELECT code, is_demo FROM public.farms ORDER BY code'
    );
    expect(demoFarms.rows.every((f) => f.is_demo === true)).toBe(true);
  });

  it('menolak catatan operasional yang mengisi animal_id dan group_id secara bersamaan (constraint XOR)', async () => {
    await expect(
      withRlsUser(pg, USER_OPERATOR_FARM1, async (tx) => {
        await tx.query(
          `INSERT INTO public.feed_records
            (farm_id, group_id, animal_id, feed_date, feed_name, feed_category, quantity_offered_kg, quantity_consumed_kg)
           VALUES ($1, $2, $3, '2026-12-18', 'Pakan Uji', 'konsentrat', 10, 10)`,
          [FARM_1_MAROS, BROILER_GROUP_FARM1, DAIRY_COW_FARM1]
        );
      })
    ).rejects.toThrow();
  });

  it('menolak catatan kelahiran apabila lahir hidup + lahir mati tidak sama dengan jumlah lahir total', async () => {
    await expect(
      withRlsUser(pg, USER_OPERATOR_FARM1, async (tx) => {
        await tx.query(
          `INSERT INTO public.birth_records
            (farm_id, female_animal_id, birth_date, total_born, born_alive, stillborn)
           VALUES ($1, $2, '2026-12-18', 10, 8, 1)`,
          [FARM_1_MAROS, DAIRY_COW_FARM1]
        );
      })
    ).rejects.toThrow();
  });

  it('menegakkan isolasi lintas peternakan: pengguna Farm 1 TIDAK dapat membaca atau menulis data Farm 2', async () => {
    // Operator Farm 1 hanya melihat ternak Farm 1, tidak melihat GOWA-SAPI-01 milik Farm 2
    const farm1View = await withRlsUser(pg, USER_OPERATOR_FARM1, async (tx) => {
      const res = await tx.query<{ animal_code: string; farm_id: string }>(
        'SELECT animal_code, farm_id FROM public.animals'
      );
      return res.rows;
    });
    expect(farm1View.length).toBeGreaterThan(0);
    expect(farm1View.every((a) => a.farm_id === FARM_1_MAROS)).toBe(true);
    expect(farm1View.some((a) => a.animal_code === 'GOWA-SAPI-01')).toBe(false);

    // Owner Farm 2 hanya melihat GOWA-SAPI-01 milik Farm 2
    const farm2View = await withRlsUser(pg, USER_OWNER_FARM2, async (tx) => {
      const res = await tx.query<{ animal_code: string; farm_id: string }>(
        'SELECT animal_code, farm_id FROM public.animals'
      );
      return res.rows;
    });
    expect(farm2View.length).toBe(1);
    expect(farm2View[0].animal_code).toBe('GOWA-SAPI-01');

    // Operator Farm 1 ditolak RLS ketika mencoba menyisipkan data ke Farm 2
    await expect(
      withRlsUser(pg, USER_OPERATOR_FARM1, async (tx) => {
        await tx.query(
          `INSERT INTO public.tasks (farm_id, task_category, title, due_date)
           VALUES ($1, 'other', 'Injeksi Lintas Peternakan Ilegal', '2026-12-20')`,
          [FARM_2_GOWA]
        );
      })
    ).rejects.toThrow(/row-level security/i);
  });

  it('menegakkan pembatasan peran Viewer (hanya baca) dan Operator (operasional boleh, keuangan ditolak)', async () => {
    // Viewer dapat membaca populasi & produksi Farm 1
    const viewerRead = await withRlsUser(pg, USER_VIEWER_FARM1, async (tx) => {
      const res = await tx.query('SELECT id FROM public.production_records');
      return res.rows.length;
    });
    expect(viewerRead).toBeGreaterThan(0);

    // Viewer DITOLAK saat mencoba menambah catatan pakan
    await expect(
      withRlsUser(pg, USER_VIEWER_FARM1, async (tx) => {
        await tx.query(
          `INSERT INTO public.feed_records
            (farm_id, group_id, feed_date, feed_name, feed_category, quantity_offered_kg, quantity_consumed_kg)
           VALUES ($1, $2, '2026-12-18', 'Pakan Ilegal Viewer', 'pakan_jadi', 50, 50)`,
          [FARM_1_MAROS, BROILER_GROUP_FARM1]
        );
      })
    ).rejects.toThrow(/row-level security/i);

    // Operator DIIZINKAN mencatat pakan operasional
    await withRlsUser(pg, USER_OPERATOR_FARM1, async (tx) => {
      const inserted = await tx.query<{ id: string }>(
        `INSERT INTO public.feed_records
          (farm_id, group_id, feed_date, feed_name, feed_category, quantity_offered_kg, quantity_consumed_kg)
         VALUES ($1, $2, '2026-12-18', 'Pakan Harian Operator Valid', 'pakan_jadi', 25, 24.5)
         RETURNING id`,
        [FARM_1_MAROS, BROILER_GROUP_FARM1]
      );
      expect(inserted.rows.length).toBe(1);
    });

    // Operator DITOLAK saat mencoba membuat transaksi keuangan (hanya Owner/Admin/Manager)
    await expect(
      withRlsUser(pg, USER_OPERATOR_FARM1, async (tx) => {
        await tx.query(
          `INSERT INTO public.financial_transactions
            (farm_id, category_id, transaction_code, transaction_date, flow_type, amount, description)
           VALUES ($1, '13000000-0000-4000-8000-000000000005', 'TRX-ILEGAL-OP', '2026-12-18', 'income', 100000, 'Tes ilegal')`,
          [FARM_1_MAROS]
        );
      })
    ).rejects.toThrow(/row-level security/i);

    // Owner DIIZINKAN membuat transaksi keuangan
    await withRlsUser(pg, USER_OWNER_FARM1, async (tx) => {
      const txRes = await tx.query<{ id: string }>(
        `INSERT INTO public.financial_transactions
          (farm_id, category_id, transaction_code, transaction_date, flow_type, amount, description)
         VALUES ($1, '13000000-0000-4000-8000-000000000004', 'TRX-KOMPOS-01', '2026-12-18', 'income', 450000, 'Penjualan pupuk kandang')
         RETURNING id`,
        [FARM_1_MAROS]
      );
      expect(txRes.rows.length).toBe(1);
    });
  });

  it('menangani lingkungan Serverless Vercel dan filesystem read-only (EROFS) tanpa gagal mkdir .data', async () => {
    const prevVercel = process.env.VERCEL;
    const prevCustomDir = process.env.FARMTRACK_LOCAL_PG_DIR;
    try {
      process.env.VERCEL = '1';
      delete process.env.FARMTRACK_LOCAL_PG_DIR;
      const resolvedDir = resolveDefaultPgDataDir();
      expect(resolvedDir).toBeDefined();
      expect(resolvedDir?.startsWith(os.tmpdir())).toBe(true);
      expect(resolvedDir?.includes('.data')).toBe(false);
    } finally {
      if (prevVercel === undefined) delete process.env.VERCEL;
      else process.env.VERCEL = prevVercel;
      if (prevCustomDir === undefined) delete process.env.FARMTRACK_LOCAL_PG_DIR;
      else process.env.FARMTRACK_LOCAL_PG_DIR = prevCustomDir;
    }

    // Simulasikan direktori read-only (chmod 0555, seperti /var/task di Vercel) tanpa menyentuh /proc
    const fs = await import('node:fs');
    const path = await import('node:path');
    const readOnlyRoot = path.join(os.tmpdir(), `farmtrack-ro-test-${Date.now()}`);
    fs.mkdirSync(readOnlyRoot, { recursive: true });
    fs.chmodSync(readOnlyRoot, 0o555);

    const fallbackPg = await createMigratedPGlite(path.join(readOnlyRoot, '.data', 'farmtrack-pg'));
    try {
      const checkFarms = await fallbackPg.query<{ total: string }>(
        'SELECT COUNT(*)::text AS total FROM public.farms'
      );
      expect(Number(checkFarms.rows[0]?.total ?? 0)).toBeGreaterThanOrEqual(2);
    } finally {
      await fallbackPg.close();
      fs.chmodSync(readOnlyRoot, 0o755);
      fs.rmSync(readOnlyRoot, { recursive: true, force: true });
    }
  });

  it('membuat profil, peternakan pertama, dan keanggotaan owner otomatis bagi pengguna baru Supabase Auth (migrasi 0003)', async () => {
    const newCloudUserId = '29999999-0000-4000-8000-000000000099';
    await pg.query(
      `INSERT INTO auth.users (id, email, raw_user_meta_data)
       VALUES ($1, 'pemilik.baru@peternakan.id', '{"full_name":"Ir. Surya Darma","farm_name":"Peternakan Surya Mandiri","province":"Sulawesi Selatan","regency_city":"Kab. Bone"}'::jsonb)`,
      [newCloudUserId]
    );

    await withRlsUser(pg, newCloudUserId, async (tx) => {
      const prof = await tx.query<{ full_name: string; default_farm_id: string | null }>(
        'SELECT full_name, default_farm_id FROM public.profiles WHERE id = $1',
        [newCloudUserId]
      );
      expect(prof.rows.length).toBe(1);
      expect(prof.rows[0].full_name).toBe('Ir. Surya Darma');
      expect(prof.rows[0].default_farm_id).toBeTruthy();

      const member = await tx.query<{ role_code: string; farm_name: string }>(
        `SELECT fm.role_code, f.name AS farm_name
         FROM public.farm_members fm
         JOIN public.farms f ON f.id = fm.farm_id
         WHERE fm.user_id = $1`,
        [newCloudUserId]
      );
      expect(member.rows.length).toBe(1);
      expect(member.rows[0].role_code).toBe('owner');
      expect(member.rows[0].farm_name).toBe('Peternakan Surya Mandiri');
    });
  });
});
