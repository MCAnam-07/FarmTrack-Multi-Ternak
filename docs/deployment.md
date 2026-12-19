# Panduan Deployment Produksi — FarmTrack Multi-Ternak

## 1. Deployment ke Vercel (Serverless)

Aplikasi siap di-deploy langsung ke **Vercel** baik dalam **Mode Produksi (Supabase Cloud)** maupun **Mode Demonstrasi Serverless**:

- **Kompatibilitas Read-Only Filesystem (`/var/task`)**: Lingkungan Vercel Serverless memasang direktori kode `/var/task` secara *read-only*. Ketika variabel lingkungan Supabase belum diisi, `src/lib/db/local-pg.ts` otomatis mendeteksi runtime Vercel (`process.env.VERCEL`) atau filesystem *read-only* dan mengalihkan direktori kerja PostgreSQL lokal (PGlite) ke `os.tmpdir()` (`/tmp/farmtrack-pg`) dengan fallback otomatis ke *in-memory PostgreSQL* apabila direktori sementara terkunci, sehingga bebas dari galat `EROFS: read-only file system, mkdir '/var/task/.data'`.
- **File Tracing Migrasi SQL**: `next.config.ts` menyertakan `outputFileTracingIncludes` untuk `./supabase/**/*` sehingga skema, kebijakan RLS, dan data seed selalu terbawa ke dalam bundle Serverless Function.
- **Catatan Persistensi di Vercel**: Penyimpanan `/tmp` atau memori pada Serverless Function bersifat sementara (ephemeral per siklus hidup kontainer). Untuk penyimpanan permanen lintas sesi produksi, hubungkan variabel lingkungan Supabase Cloud di bawah ini.

## 2. Persiapan Proyek Supabase Cloud (Produksi Permanen)

1. Buat proyek baru di [Supabase Dashboard](https://supabase.com/dashboard).
2. Jalankan ketiga file migrasi SQL secara berurutan melalui Supabase CLI (`supabase db push`) atau **Supabase Dashboard &rarr; SQL Editor**:
   - `supabase/migrations/0001_initial_schema.sql`
   - `supabase/migrations/0002_rls_and_storage.sql`
   - `supabase/migrations/0003_reference_seed_and_auth_trigger.sql` *(memuat data referensi wajib 6 peran, 13 spesies, 19 ras, 15 kategori keuangan, serta trigger otomatis pembuatan profil & peternakan pertama pengguna baru termasuk ketika Email Confirmation aktif)*.
3. (Opsional untuk lingkungan staging/demo) Jalankan `supabase/seed.sql` apabila ingin menyertakan unit peternakan contoh (`is_demo = true`).
4. Pastikan bucket Storage `farm-vault` berstatus **Private** (`public = false`).

## 3. Konfigurasi Variabel Lingkungan

Atur variabel lingkungan berikut pada dashboard Vercel (**Project Settings -> Environment Variables**) atau platform hosting lainnya:

```env
NEXT_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=<anon-public-key>
NEXT_PUBLIC_SUPABASE_STORAGE_BUCKET=farm-vault
NEXT_PUBLIC_DEFAULT_TIMEZONE=Asia/Makassar
```

> **Keamanan**: Jangan pernah memasukkan `SUPABASE_SERVICE_ROLE_KEY` ke dalam variabel berawalan `NEXT_PUBLIC_` atau ke dalam kode frontend.

## 4. Build dan Menjalankan Produksi Mandiri

```bash
npm ci
npm run typecheck
npm run lint
npm run test
npm run build
npm run start
```

Pastikan aplikasi disajikan melalui **HTTPS** di lingkungan produksi agar Service Worker PWA (`/sw.js`) dan instalasi layar utama perangkat mobile berfungsi penuh.
