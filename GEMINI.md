# GEMINI.md — Aturan Proyek FarmTrack Multi-Ternak

Dokumen ini menjadi pedoman teknis wajib untuk seluruh pengembangan, pemeliharaan, dan pengujian **FarmTrack Multi-Ternak (Integrated Livestock Management System)**.

## 1. Arsitektur Aplikasi

- **Prinsip Utama**: Satu platform, satu database PostgreSQL terintegrasi, tiga modul komoditas peternakan (`avian` / Unggas, `ruminant` / Ruminansia, `monogastric` / Monogastrik non-unggas) dengan karakteristik pencatatan masing-masing.
- **Frontend**: Next.js (App Router), React, TypeScript (`strict: true`), Tailwind CSS, komponen UI berbasis primitif Radix/shadcn, Lucide React, React Hook Form + Zod, TanStack Table, Recharts.
- **Backend & Data**:
  - Produksi: Supabase (`@supabase/supabase-js`, `@supabase/ssr`) dengan PostgreSQL, Supabase Auth, Supabase Storage, dan Row Level Security (RLS).
  - Mode Demonstrasi Lokal: Apabila variabel lingkungan Supabase belum tersedia, server menggunakan PostgreSQL lokal terintegrasi (`@electric-sql/pglite`) yang menjalankan file migrasi `supabase/migrations/*.sql` dan `supabase/seed.sql` yang sama. Mode ini wajib menampilkan label demonstrasi secara eksplisit.
- **Pemisahan Lapisan**:
  - `src/lib/calculations/`: Seluruh rumus domain peternakan dan HPP (murni TypeScript, tanpa ketergantungan UI).
  - `src/lib/validations/`: Skema validasi input menggunakan Zod.
  - `src/lib/permissions/`: Matriks otorisasi RBAC 6 peran (`owner`, `administrator`, `manager`, `operator`, `technical_staff`, `viewer`).
  - `src/lib/db/` & `src/lib/supabase/`: Akses database terpusat dan kebijakan keamanan.
  - `src/lib/offline/` & `src/lib/sync/`: Penyimpanan lokal Dexie (IndexedDB), antrean mutasi offline, dan rekonsiliasi konflik.

## 2. Standar Coding & Lokalisasi

- **TypeScript Strict**: Dilarang menggunakan `any` tanpa justifikasi teknis tertulis.
- **Bahasa & Format**:
  - Bahasa antarmuka dan pesan validasi: **Bahasa Indonesia**.
  - Penyimpanan waktu: **UTC (ISO-8601 `TIMESTAMPTZ`)**; tampilan default: **`Asia/Makassar` (WITA)** dengan format **`DD/MM/YYYY`**.
  - Mata uang: **Rupiah (`IDR`)**, format angka Indonesia (`1.250,50`).
  - Satuan wajib eksplisit (`ekor`, `kg`, `gram`, `liter`, `butir`, `dosis`, `sak`, `m²`).
- **Komponen UI**:
  - Palet warna: Primary Forest Green `#166534`, Secondary Emerald `#16A34A`, Background `#F8FAFC`, Surface `#FFFFFF`, Text Primary `#1E293B`, Text Secondary `#64748B`, Warning `#F59E0B`, Danger `#DC2626`.
  - Setiap halaman data wajib memiliki skeleton/loading state, empty state bermakna, error state, toast notifikasi, dan dialog konfirmasi untuk aksi krusial.

## 3. Keamanan & Otorisasi

1. **Row Level Security (RLS)** aktif pada seluruh tabel privat milik peternakan.
2. Isolasi penuh antarpeternakan (`farm_id`): pengguna hanya dapat mengakses data peternakan tempat ia terdaftar aktif di `farm_members`.
3. Otorisasi wajib diperiksa di sisi server (Route Handlers / Server Actions) DAN kebijakan database, bukan hanya menyembunyikan tombol di UI.
4. `Viewer` hanya memiliki akses baca (`SELECT`).
5. Dilarang menyimpan atau mengekspos `SUPABASE_SERVICE_ROLE_KEY` maupun kredensial rahasia di kode klien (`NEXT_PUBLIC_*`).
6. Setiap mutasi penting wajib mencatat jejak di tabel `audit_logs`.

## 4. Aturan Database

1. Seluruh perubahan skema wajib ditulis sebagai migrasi SQL idempoten/terkontrol di `supabase/migrations/`.
2. Catatan yang dapat merujuk ke individu (`animal_id`) atau kelompok (`group_id`) wajib mematuhi constraint agar keduanya tidak terisi secara bertentangan.
3. Pergerakan stok persediaan wajib berbasis ledger (`inventory_transactions`); dilarang mengubah saldo stok tanpa transaksi tercatat.
4. Data contoh pada `supabase/seed.sql` wajib memiliki penanda `is_demo = true`.

## 5. Aturan Perhitungan Peternakan & HPP

1. **Populasi Akhir**: `Populasi Awal + Masuk + Kelahiran - Kematian - Afkir - Penjualan - Transfer Keluar + Transfer Masuk`. Perpindahan internal antarkandang di peternakan yang sama tidak mengubah total populasi peternakan.
2. **Mortalitas (%)**: `Kematian / Populasi Berisiko × 100%` dengan metode populasi berisiko yang terdokumentasi (`initial_plus_additions`).
3. **ADG**: `(Bobot Akhir - Bobot Awal) / Jumlah Hari`. Tolak jika `hari <= 0` atau bobot tidak valid.
4. **FCR**: `Total Konsumsi Pakan / Pertambahan Bobot Hidup` dengan dokumentasi metode penyesuaian biomassa saat ada kematian/panen/penjualan. Jangan menampilkan angka presisi semu jika data bobot tidak memadai.
5. **HDP (%)**: `Total Telur / Total Hen-Days × 100%`.
6. **Produktivitas Susu**: `Total Susu (liter) / Ternak Laktasi / Hari Pengukuran`.
7. **Formulasi Pakan**: Standar nutrisi dipisahkan menurut kelompok spesies (`avian`, `ruminant`, `monogastric`). Nilai nutrien bahan yang belum diketahui wajib `null` (bukan `0`) dan ditandai belum lengkap.
8. **Keuangan & HPP**:
   - Gunakan *Weighted Average Cost* (WAC) untuk persediaan.
   - Pembelian stok persediaan (kas keluar menjadi aset stok) dan pemakaian stok ke kandang/batch **tidak boleh dihitung dua kali** dalam biaya produksi.
   - Jangan pernah menjumlahkan atau mencampur satuan output yang berbeda (`kg`, `liter`, `butir`, `ekor`) dalam satu angka HPP atau KPI produksi.
   - Nilai tidak tersedia harus dikembalikan sebagai `null` beserta peringatan ketidaklengkapan, bukan disembunyikan sebagai `0`.

## 6. Aturan Offline & Sinkronisasi

1. Mutasi saat offline disimpan di IndexedDB (Dexie) dengan `id` (UUID), `idempotency_key`, `local_timestamp`, `user_id`, `farm_id`, `entity_type`, `operation_type`, `base_version`, dan `sync_status` (`pending`, `syncing`, `synced`, `failed`, `conflict`).
2. Dilarang melakukan *silent last-write-wins* pada data operasional yang bertentangan versi (`version` / `updated_at`); konflik wajib dicatat ke `sync_conflicts` dan disajikan kepada pengguna untuk direkonsiliasi.
3. Cache offline hanya menyimpan aset shell aplikasi dan data peternakan milik sesi aktif yang diizinkan.

## 7. Standar Pengujian & Melanjutkan Pekerjaan

- Jalankan `npm run typecheck`, `npm run lint`, dan `npm run test` sebelum menandai tahapan selesai.
- Rumus perhitungan, aturan ledger stok/HPP, kebijakan RLS lintas-peternakan, serta antrean sinkronisasi offline wajib memiliki pengujian otomatis di `tests/`.
- Verifikasi antarmuka dan alur pengguna melalui browser nyata.
- Perbarui `docs/implementation-status.md` setiap kali menyelesaikan fase besar agar status pekerjaan selalu terdokumentasi akurat.
