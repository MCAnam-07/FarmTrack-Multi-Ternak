# Skema Database PostgreSQL & RLS — FarmTrack Multi-Ternak

Database terdiri atas **40 tabel ternormalisasi** pada skema `public` (lihat `supabase/migrations/0001_initial_schema.sql` dan `0002_rls_and_storage.sql`).

## 1. Kelompok Tabel

### A. User dan Organisasi (5 Tabel)
1. `roles` — Definisi 6 peran (`owner`, `administrator`, `manager`, `operator`, `technical_staff`, `viewer`).
2. `profiles` — Profil pengguna terhubung ke `auth.users(id)`, zona waktu default `Asia/Makassar`.
3. `farms` — Identitas unit peternakan, lokasi wilayah administratif, luas lahan, penanda `is_demo`, dan `version`.
4. `farm_members` — Relasi keanggotaan pengguna pada setiap unit peternakan beserta `role_code`.
5. `farm_invitations` — Token undangan anggota peternakan baru.

### B. Master Peternakan (5 Tabel)
6. `farm_locations` — Zona kandang, area karantina, gudang pakan, gudang obat/vaksin, unit produksi.
7. `housing_units` — Kandang & unit pemeliharaan dengan kapasitas ekor dan `allowed_livestock_groups`.
8. `species` — 13 spesies bawaan (`avian`: 6, `ruminant`: 5, `monogastric`: 2) dan dapat diperluas tanpa ubah skema.
9. `breeds` — Ras / strain per spesies.
10. `production_types` — Jenis tujuan pemeliharaan beserta satuan output utama (`kg`, `butir`, `liter`, `ekor`).

### C. Data Ternak (4 Tabel)
11. `production_cycles` — Siklus produksi per periode pemeliharaan.
12. `animal_groups` — Kelompok / batch unggas dan klasifikasi kelompok produksi monogastrik.
13. `animals` — Identitas ternak individual (ear tag, silsilah `dam_id`/`sire_id`, ciri fisik, tahap produksi).
14. `animal_movements` — Perpindahan internal antarkandang (tidak mengubah total populasi peternakan).

### D. Pencatatan Operasional (14 Tabel)
15. `population_events` — Ledger event perubahan populasi (`initial`, `addition`, `birth`, `mortality`, `cull`, `sale`, `transfer_out`, `transfer_in`).
16. `weight_records` — Penimbangan terpisah antara `individual` dan `group_sampling` / `group_bulk`.
17. `feed_materials` — Master bahan pakan dengan nilai nutrien `NULL` apabila belum diuji (bukan `0`).
18. `feed_formulations` — Header resep ransum spesifik per `target_livestock_group`.
19. `feed_formulation_items` — Komposisi persentase bahan penyusun ransum.
20. `feed_records` — Catatan pemberian pakan, sisa pakan, konsumsi aktual, dan konsumsi air minum.
21. `health_records` — Pemeriksaan kesehatan, gejala, dan status validasi dokter hewan.
22. `treatment_records` — Pengobatan, dosis, `withdrawal_period_days`, dan `safe_consumption_date`.
23. `vaccination_records` — Riwayat vaksinasi dan jadwal pengingat berikutnya.
24. `reproduction_records` — Siklus birahi, perkawinan alami, dan Inseminasi Buatan (IB).
25. `pregnancy_checks` — Pemeriksaan kebuntingan (PKB / USG / palpasi).
26. `birth_records` — Kelahiran dengan constraint `born_alive + stillborn = total_born`.
27. `weaning_records` — Penyapihan anakan & bobot sapih.
28. `production_records` — Produksi telur (`butir`) dan pemerahan susu pagi/siang/sore (`liter`).

### E. Persediaan (4 Tabel)
29. `suppliers` — Pemasok pakan, bibit, obat, dan perlengkapan.
30. `inventory_items` — Master barang gudang dengan `min_stock`, `current_stock`, dan `weighted_avg_cost`.
31. `inventory_lots` — Lot penerimaan barang & tanggal kedaluwarsa.
32. `inventory_transactions` — Ledger pergerakan stok (satu-satunya sumber perhitungan saldo stok aktual).

### F. Keuangan & HPP (4 Tabel)
33. `financial_categories` — Kategori pemasukan & pengeluaran dengan klasifikasi `fixed`/`variable`, `direct`/`indirect`, serta flag `is_inventory_purchase`.
34. `financial_transactions` — Buku kas pemasukan dan pengeluaran.
35. `production_cost_allocations` — Alokasi biaya produksi untuk HPP.
36. `sales_records` — Rincian penjualan ternak, telur, susu, dan hasil samping.

### G. Pengingat, Audit & Konflik Sinkronisasi (4 Tabel)
37. `tasks` — Jadwal kegiatan & pengingat ber-versi.
38. `notifications` — Peringatan stok menipis, masa henti obat, dan jadwal reproduksi.
39. `audit_logs` — Jejak audit *append-only* seluruh perubahan penting.
40. `sync_conflicts` — Penyimpanan konflik versi mutasi offline untuk rekonsiliasi manual.

## 2. Integritas Relasi & Kebijakan RLS

- **Constraint XOR Individu vs Kelompok**: Seluruh tabel operasional yang dapat merujuk ke `animal_id` atau `group_id` memiliki `CHECK` constraint eksplisit agar satu catatan tidak pernah merujuk keduanya secara bertentangan.
- **Row Level Security (RLS)**: Diaktifkan (`ENABLE ROW LEVEL SECURITY`) pada seluruh 40 tabel. Fungsi `public.is_farm_member(farm_id)` dan `public.has_farm_role(farm_id, allowed_roles)` menjamin isolasi penuh antarpeternakan serta membatasi peran `viewer` hanya untuk operasi `SELECT`.
