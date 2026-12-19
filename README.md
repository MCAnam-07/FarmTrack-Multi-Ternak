# FarmTrack Multi-Ternak

**Integrated Livestock Management System**

FarmTrack Multi-Ternak adalah aplikasi web modern berbasis **Next.js App Router**, **TypeScript Strict**, dan **PostgreSQL / Supabase** untuk membantu pencatatan, pemantauan, pengelolaan, perhitungan Harga Pokok Produksi (HPP), serta analisis performa operasional peternakan secara sistematis—baik dalam kondisi **online** maupun **offline di kandang (PWA)**.

---

## 1. Deskripsi FarmTrack

FarmTrack Multi-Ternak dirancang dengan prinsip utama:

> **Satu platform, satu database terintegrasi, tiga modul peternakan dengan karakteristik pencatatan masing-masing.**

Aplikasi mendukung tiga kelompok komoditas utama:
1. **Unggas (*Avian*)** — Berbasis kelompok/batch: Ayam Broiler, Ayam Petelur, Ayam Kampung, Itik, Bebek, dan Puyuh.
2. **Ruminansia (*Ruminant*)** — Berbasis kartu individu & silsilah: Sapi Potong, Sapi Perah, Kambing, Domba, dan Kerbau.
3. **Monogastrik Non-Unggas (*Non-Avian Monogastric*)** — Berbasis hybrid (indukan/pejantan individu & klasifikasi kelompok produksi): Babi, Kelinci, dan dapat diperluas ke komoditas monogastrik lainnya tanpa perubahan arsitektur database.

---

## 2. Fitur Aplikasi

- **Multi-Unit Peternakan & Biosekuriti Kandang**: Kelola beberapa peternakan, zona fasilitas (kandang, karantina, gudang pakan, ruang obat), serta validasi kapasitas dan pembatasan komoditas per kandang.
- **Modul Unggas**: Chick-in batch, event populasi, pemisahan sampling bobot kelompok dari bobot individu, konsumsi pakan & air minum, produksi telur harian/bulanan, serta 7 indikator otomatis (Populasi Akhir, Mortalitas, ADG, FCR biomassa teradjust, HDP, Konsumsi Pakan/Ekor, Produksi Telur Kelompok).
- **Modul Ruminansia**: Halaman profil & riwayat per individu ternak, silsilah induk/pejantan, kurva bobot badan & Body Condition Score (BCS), pemerahan susu (pagi/siang/sore + uji kualitas), perkawinan/Inseminasi Buatan (IB), Pemeriksaan Kebuntingan (PKB), kelahiran, dan penyapihan.
- **Modul Monogastrik Non-Unggas**: 8 klasifikasi kelompok produksi (`Indukan`, `Pejantan`, `Pembibitan`, `Anakan`, `Pembesaran`, `Penggemukan`, `Siap Jual`, `Afkir`), pemantauan *litter size*, tingkat keberhasilan penyapihan, dan jarak antar kelahiran (*farrowing/kindling interval*).
- **Formulasi Ransum Spesifik Spesies**: Master bahan pakan dengan penanganan nutrien belum diuji sebagai `NULL` (bukan angka asumsi `0`) dan standar evaluasi nutrisi terpisah untuk Unggas (ME kcal/kg), Ruminansia (TDN %), dan Monogastrik.
- **Kesehatan, Pengobatan & Masa Henti Obat**: Dokumentasi gejala, status validasi dokter hewan (bukan diagnosis otomatis), pengawasan masa henti obat (*withdrawal time*), dan pengingat vaksinasi booster.
- **Persediaan Berbasis Ledger & WAC**: Buku besar mutasi stok (`inventory_transactions`) dengan perhitungan *Weighted Average Cost* (WAC), peringatan batas stok minimum, dan pelacakan kedaluwarsa.
- **Keuangan & HPP Anti-Hitung-Ganda**: Memisahkan pembelian stok persediaan dari alokasi biaya pemakaian stok ke produksi, serta menghitung HPP per satuan output secara terpisah (`IDR/kg`, `IDR/butir`, `IDR/liter`, `IDR/ekor`).
- **Dashboard 10 KPI & 9 Grafik + 14 Jenis Laporan**: Filter multidimensi dengan ekspor langsung ke **Excel (`.xlsx`)**, **PDF (`.pdf`)**, dan **CSV (`.csv`)**.
- **Hybrid Online–Offline (PWA)**: Antrean mutasi offline di IndexedDB (Dexie) dengan UUID, *idempotency key*, deteksi konflik berbasis `version` (tanpa *silent last-write-wins*), serta antarmuka rekonsiliasi konflik.
- **Keamanan 6 Peran & PostgreSQL RLS**: `Owner`, `Administrator`, `Manager`, `Operator`, `Technical Staff`, dan `Viewer` ditegakkan di server dan database.

---

## 3. Teknologi

| Lapisan | Teknologi |
| :--- | :--- |
| **Frontend** | Next.js 16 (App Router), React 19, TypeScript (`strict: true`), Tailwind CSS 4 |
| **Komponen UI & Tabel** | Primitif Radix UI / shadcn/ui, Lucide React, TanStack Table v9, Recharts, Sonner |
| **Formulir & Validasi** | React Hook Form + Zod |
| **Database & Backend** | Supabase (`@supabase/supabase-js`, `@supabase/ssr`), PostgreSQL + RLS, PGlite (mode demo lokal) |
| **Offline & PWA** | Web App Manifest, Service Worker (`/sw.js`), Dexie (IndexedDB) |
| **Laporan & Ekspor** | SheetJS (`xlsx`), `jspdf` + `jspdf-autotable`, CSV UTF-8 BOM |
| **Quality Assurance** | TypeScript Compiler, ESLint, Vitest (`fake-indexeddb` + PostgreSQL RLS tests), Playwright |

---

## 4. Persyaratan Instalasi

- **Node.js** versi `>= 20.19` (direkomendasikan Node.js 22 LTS).
- **npm** versi `>= 10`.
- (Opsional untuk mode produksi cloud) Proyek **Supabase** aktif.

---

## 5. Cara Menjalankan Proyek

```bash
# 1. Pasang seluruh dependency
npm install

# 2. Salin template environment variable
cp .env.example .env.local

# 3. Jalankan server pengembangan (http://localhost:3000)
npm run dev
```

Apabila `NEXT_PUBLIC_SUPABASE_URL` pada `.env.local` dibiarkan kosong, aplikasi secara otomatis berjalan dalam **Mode Demonstrasi Lokal** menggunakan mesin PostgreSQL terintegrasi (`@electric-sql/pglite`) yang mengeksekusi migrasi SQL dan `seed.sql` secara nyata ke folder `.data/farmtrack-pg` serta menampilkan label demonstrasi secara jelas di antarmuka.

---

## 6. Konfigurasi Supabase

1. Buat proyek baru di [Supabase](https://supabase.com).
2. Salin **Project URL** dan **Anon Public Key** dari menu *Project Settings > API*.
3. Jalankan migrasi SQL pada `supabase/migrations/0001_initial_schema.sql` dan `supabase/migrations/0002_rls_and_storage.sql` melalui Supabase CLI (`supabase db push`) atau SQL Editor.
4. Pastikan bucket Storage privat bernama `farm-vault` telah terbentuk oleh migrasi ke-2.

---

## 7. Environment Variables

Lihat `.env.example`:

| Variabel | Wajib di Produksi | Keterangan |
| :--- | :--- | :--- |
| `NEXT_PUBLIC_SUPABASE_URL` | Ya | URL endpoint proyek Supabase |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Ya | Public anon key Supabase (aman di browser karena dilindungi RLS) |
| `NEXT_PUBLIC_SUPABASE_STORAGE_BUCKET` | Opsional | Nama bucket privat (default: `farm-vault`) |
| `NEXT_PUBLIC_DEFAULT_TIMEZONE` | Opsional | Zona waktu tampilan default (default: `Asia/Makassar`) |
| `FARMTRACK_LOCAL_SESSION_SECRET` | Mode Demo Lokal | Kunci HMAC penandatangan cookie sesi lokal |
| `FARMTRACK_LOCAL_PG_DIR` | Mode Demo Lokal | Direktori penyimpanan PGlite lokal (default: `.data/farmtrack-pg`) |

> **Penting**: Jangan pernah menaruh `SUPABASE_SERVICE_ROLE_KEY` pada kode frontend atau variabel `NEXT_PUBLIC_*`.

---

## 8. Database Migrations

Seluruh perubahan struktur database dikelola secara terurut pada `supabase/migrations/`:
- `0001_initial_schema.sql`: Membuat 40 tabel ternormalisasi, foreign key, check constraint (termasuk XOR `animal_id` vs `group_id`), index pencarian, dan trigger `version` + `updated_at`.
- `0002_rls_and_storage.sql`: Mengaktifkan Row Level Security (RLS) pada seluruh 40 tabel, fungsi keamanan `is_farm_member` & `has_farm_role`, serta kebijakan bucket privat `farm-vault`.

---

## 9. Seed Data

File `supabase/seed.sql` mengisi:
- 6 peran pengguna standar.
- 13 spesies ternak (6 Unggas, 5 Ruminansia, 2 Monogastrik Non-Unggas) beserta 19 ras/strain.
- 15 kategori transaksi keuangan standar (membedakan biaya tetap/variabel, langsung/tidak langsung, dan pembelian stok persediaan).
- 2 unit peternakan contoh berlabel `is_demo = TRUE` (**Peternakan Terpadu Nusantara (DEMO)** dan **Unit Ternak Mandiri Gowa (DEMO)**) beserta akun demo lintas peran (sandi: `FarmTrack2026!`).

---

## 10. Struktur Folder

```text
├── public/
│   ├── icons/                # Ikon PWA (192x192 & 512x512)
│   ├── manifest.json         # Konfigurasi PWA
│   └── sw.js                 # Service Worker shell statis (aman tanpa cache API privat)
├── src/
│   ├── app/
│   │   ├── (auth)/           # Halaman Login, Register, Lupa & Reset Kata Sandi
│   │   ├── (dashboard)/      # Seluruh halaman modul utama & pengaturan
│   │   └── api/              # Route Handlers (auth, farm-data, mutations, sync)
│   ├── components/           # Primitif UI, AppShell responsif, DataTable TanStack v9
│   ├── config/               # Struktur navigasi sidebar & pengaturan
│   ├── features/             # Komponen fitur modular per domain peternakan
│   ├── hooks/                # Provider sinkronisasi hybrid online-offline
│   ├── lib/
│   │   ├── auth/             # Manajemen sesi & pemeriksaan otorisasi server
│   │   ├── calculations/     # Rumus murni performa ternak, WAC, HPP & formulasi
│   │   ├── db/               # Adapter PostgreSQL & repository transaksional
│   │   ├── exports/          # Pengekspor laporan Excel, PDF, dan CSV
│   │   ├── offline/          # Skema Dexie IndexedDB & antrean mutasi
│   │   ├── permissions/      # Matriks RBAC 6 peran
│   │   ├── supabase/         # Klien @supabase/ssr browser & server
│   │   ├── utils/            # Pemformat tanggal WITA, Rupiah, dan angka Indonesia
│   │   └── validations/      # Skema validasi Zod berbahasa Indonesia
│   ├── types/                # Definisi tipe TypeScript strict
│   └── proxy.ts              # Proteksi rute Next.js 16 & penyegaran sesi
├── supabase/
│   ├── migrations/           # Migrasi SQL skema & RLS
│   ├── seed.sql              # Data awal & peternakan demo
│   └── config.toml           # Konfigurasi Supabase CLI
├── tests/
│   ├── unit/                 # Unit test seluruh rumus perhitungan & HPP
│   ├── integration/          # Uji PostgreSQL RLS 40 tabel & sinkronisasi konflik offline
│   └── e2e/                  # Skenario pengujian browser Playwright
└── docs/                     # Dokumentasi arsitektur, database, rumus, offline, deployment
```

---

## 11. Cara Menjalankan Testing

```bash
# Pemeriksaan tipe TypeScript strict
npm run typecheck

# Pemeriksaan kualitas kode ESLint
npm run lint

# Menjalankan seluruh unit test & integration test (rumus, 40 tabel, RLS, offline sync)
npm run test

# Menjalankan pengujian browser end-to-end dengan Playwright
npm run test:e2e
```

---

## 12. Cara Membangun Production Build

```bash
npm run build
npm run start
```

---

## 13. Cara Deployment

Lihat panduan lengkap di [`docs/deployment.md`](./docs/deployment.md). Aplikasi siap di-deploy ke Vercel, Google Cloud Run, atau server Node.js/Docker dengan database Supabase PostgreSQL.

---

## 14. Penjelasan Offline Mode

Lihat rincian teknis di [`docs/offline-sync.md`](./docs/offline-sync.md):
1. Ketika perangkat kehilangan koneksi internet (atau saat pengguna menyalakan **Simulasi Mode Offline** di `/settings/sync`), pencatatan operasional (populasi, penimbangan, pemberian pakan, kesehatan, produksi telur/susu, jadwal) disimpan ke **IndexedDB** dengan status `PENDING`.
2. Saat koneksi kembali tersedia, aplikasi dibuka, tab kembali aktif, atau tombol sinkronisasi ditekan, antrean dikirim ke `/api/sync` menggunakan `idempotency_key` agar bebas duplikasi.
3. Apabila data yang diubah secara offline ternyata telah diperbarui pengguna lain di server (`base_version` berbeda dari `server_current_version`), sistem menolak *silent last-write-wins*, mencatatnya ke `sync_conflicts`, dan menampilkan antarmuka perbandingan di `/settings/sync` untuk direkonsiliasi secara eksplisit.

---

## 15. Keterbatasan Fitur & Catatan Mode Demonstrasi

1. **Pengiriman Email SMTP pada Mode Demonstrasi Lokal**: Ketika variabel Supabase Cloud belum dikonfigurasi, fitur *Lupa Kata Sandi* tidak mengirim email keluar karena berjalan di mesin PostgreSQL lokal tanpa server SMTP eksternal; pengguna tetap dapat memperbarui kata sandi melalui halaman *Reset Kata Sandi*.
2. **Unggah File Media Cloud**: Penyimpanan fisik objek lampiran/foto ke bucket `farm-vault` memerlukan kredensial Supabase Storage aktif; kebijakan RLS bucket `storage.objects` telah disiapkan penuh pada migrasi `0002_rls_and_storage.sql`.
3. **Mutasi Keuangan & Administrasi Saat Offline**: Demi menjaga integritas saldo kas dan hak akses pengguna, pencatatan transaksi keuangan dan manajemen anggota mewajibkan koneksi online aktif, sedangkan seluruh pencatatan operasional harian kandang mendukung mode offline penuh.
