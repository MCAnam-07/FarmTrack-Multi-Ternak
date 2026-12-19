# Arsitektur Sistem — FarmTrack Multi-Ternak

## 1. Filosofi Arsitektur

**FarmTrack Multi-Ternak** dibangun dengan prinsip:

> **Satu platform, satu database PostgreSQL terintegrasi, tiga modul komoditas peternakan (`avian`, `ruminant`, `monogastric`) dengan karakteristik pencatatan masing-masing.**

Seluruh logika domain dipisahkan dari komponen antarmuka (UI) agar rumus perhitungan, aturan akuntansi persediaan/HPP, validasi data, dan otorisasi dapat diuji secara independen.

## 2. Pemisahan Lapisan (Layered Modular Architecture)

- **Presentation Layer (`src/app/`, `src/components/`, `src/features/`)**:
  - Next.js 16 App Router (Server Components untuk pengambilan snapshot awal terautentikasi + Client Components interaktif untuk formulir, grafik Recharts, tabel TanStack Table v9, dan antrean offline).
  - Palet visual Forest Green (`#166534`) & Emerald (`#16A34A`) di atas permukaan terang (`#F8FAFC` / `#FFFFFF`) untuk keterbacaan tinggi di lapangan.
- **Validation Layer (`src/lib/validations/`)**:
  - Skema Zod berbahasa Indonesia yang digunakan bersama oleh React Hook Form di klien dan Route Handlers di server.
- **Domain Calculation Layer (`src/lib/calculations/`)**:
  - Fungsi TypeScript murni tanpa ketergantungan React atau database (`livestock-metrics.ts` dan `finance-hpp.ts`).
  - Setiap fungsi mengembalikan nilai, satuan eksplisit, rumus sumber, metode perhitungan, status kelengkapan (`isComplete`), dan daftar peringatan (`warnings`).
- **Security & RBAC Layer (`src/lib/permissions/`, `src/lib/auth/`, `src/proxy.ts`)**:
  - Penegakan hak akses berlapis: pemeriksaan peran server (`assertPermission`) **dan** kebijakan PostgreSQL Row Level Security (RLS) berbasis keanggotaan aktif `farm_members`.
- **Unified Persistence Layer (`src/lib/supabase/`, `src/lib/db/`)**:
  - Mendukung **Supabase Cloud** (`@supabase/supabase-js` + `@supabase/ssr`) untuk produksi.
  - Menyediakan **Mode Demonstrasi Lokal** berbasis mesin PostgreSQL nyata (`@electric-sql/pglite`) yang mengeksekusi migrasi SQL `supabase/migrations/*.sql` dan `supabase/seed.sql` yang persis sama, lengkap dengan penegakan `SET LOCAL ROLE authenticated` untuk RLS.
- **Offline & Sync Layer (`src/lib/offline/`, `src/hooks/use-farm-sync.tsx`, `public/sw.js`)**:
  - Dexie (IndexedDB) untuk cache snapshot peternakan aktif dan antrean mutasi offline (`offline_mutations`).
  - Deteksi konflik berbasis kolom `version` dengan tabel rekonsiliasi `sync_conflicts` (tanpa *silent last-write-wins*).
