# Arsitektur Hybrid Online–Offline & Sinkronisasi — FarmTrack Multi-Ternak

## 1. Penyimpanan Lokal Terisolasi (Dexie IndexedDB)

Database IndexedDB (`FarmTrackMultiTernakOfflineDB` pada `src/lib/offline/dexie-db.ts`) memiliki dua tabel:
1. `farm_snapshots`: Menyimpan snapshot peternakan aktif berdasarkan kunci `${userId}:${farmId}` sehingga mode offline hanya dapat melihat data peternakan yang memang telah diakses sah pada perangkat tersebut.
2. `offline_mutations`: Antrean perubahan offline dengan atribut wajib:
   - `id` (UUID v4)
   - `idempotency_key` (`${farmId}:${action}:${uuid}`)
   - `local_timestamp` (ISO-8601 UTC)
   - `server_timestamp`
   - `user_id` & `farm_id`
   - `entity_type` & `entity_id`
   - `operation_type` (`create` | `update` | `delete`)
   - `base_version`
   - `sync_status` (`pending` | `syncing` | `synced` | `failed` | `conflict`)

## 2. Pemicu Sinkronisasi Multi-Jalur

Tanpa bergantung tunggal pada Background Sync API, `FarmSyncProvider` (`src/hooks/use-farm-sync.tsx`) menjalankan sinkronisasi otomatis pada empat kondisi:
1. Peristiwa browser `window.addEventListener('online')`.
2. Saat aplikasi pertama kali dibuka / dimuat.
3. Saat tab aplikasi kembali aktif (`document.visibilityState === 'visible'`).
4. Saat pengguna menekan tombol **Sinkronkan Sekarang** di bilah atas atau halaman `/settings/sync`.

## 3. Penanganan Konflik Versi (Tanpa Silent Last-Write-Wins)

1. Setiap baris data operasional utama memiliki kolom `version` yang dinaikkan otomatis oleh trigger PostgreSQL `touch_updated_at_and_version()`.
2. Ketika mutasi `update` dikirim dengan `base_version` yang berbeda dari `version` terkini di server, server **menolak menimpa data secara diam-diam**.
3. Server menyimpan kedua versi (`client_payload` dan `server_snapshot`) ke tabel `public.sync_conflicts` dengan status `unresolved` dan mengembalikan status `conflict`.
4. Pengguna melakukan rekonsiliasi secara sadar melalui halaman **Pengaturan > Database dan Sinkronisasi** (`/settings/sync`), memilih **Pertahankan Data Server** atau **Terapkan Perubahan Perangkat**, yang tercatat ke `public.audit_logs`.

## 4. Kebijakan Keamanan Service Worker (`public/sw.js`)

Service Worker hanya menyimpan aset shell statis (`/_next/static/*`, `/icons/*`, `/manifest.json`) dan secara eksplisit mengecualikan seluruh rute `/api/*` serta autentikasi agar tidak pernah menyimpan respons API privat lintas sesi pengguna.
