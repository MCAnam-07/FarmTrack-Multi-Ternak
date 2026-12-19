-- ============================================================================
-- FarmTrack Multi-Ternak — Seed Data (Master Reference & Demo Farms)
-- Seluruh data contoh peternakan diberi penanda eksplisit is_demo = TRUE
-- ============================================================================

-- 1. ROLES (6 Peran Standar)
INSERT INTO public.roles (code, name, description, permissions) VALUES
  ('owner', 'Owner (Pemilik)', 'Hak akses tertinggi pada peternakan, pengaturan anggota, keuangan, dan seluruh modul.', '["*"]'::jsonb),
  ('administrator', 'Administrator', 'Mengelola master data, pengguna non-owner, operasional, persediaan, keuangan, dan laporan.', '["farm.manage","users.manage","master.write","ops.write","inventory.write","finance.write","reports.export"]'::jsonb),
  ('manager', 'Manager (Pengelola)', 'Mengelola master kandang/pakan, operasional, persediaan, keuangan, HPP, dan laporan.', '["master.write","ops.write","inventory.write","finance.write","reports.export"]'::jsonb),
  ('operator', 'Operator Kandang', 'Mencatat kegiatan operasional harian: populasi, penimbangan, pakan, produksi, kesehatan dasar.', '["ops.write","reports.read"]'::jsonb),
  ('technical_staff', 'Technical Staff (Tenaga Teknis / Dokter Hewan)', 'Mengelola kesehatan, pengobatan, vaksinasi, reproduksi, formulasi ransum, dan evaluasi performa.', '["ops.write","health.write","reproduction.write","formulation.write","reports.export"]'::jsonb),
  ('viewer', 'Viewer (Pembaca / Mahasiswa / Auditor)', 'Akses baca seluruh dashboard dan laporan tanpa hak mengubah data.', '["ops.read","reports.read"]'::jsonb)
ON CONFLICT (code) DO UPDATE SET
  name = EXCLUDED.name,
  description = EXCLUDED.description,
  permissions = EXCLUDED.permissions;

-- 2. SPECIES (13 Komoditas Utama dari 3 Kelompok Ternak)
INSERT INTO public.species (id, code, name, scientific_name, livestock_group, primary_tracking_mode, supports_egg_production, supports_milk_production, supports_individual_reproduction, default_gestation_days) VALUES
  -- UNGGAS (AVIAN)
  ('10000000-0000-4000-8000-000000000101', 'ayam_broiler', 'Ayam Broiler', 'Gallus gallus domesticus', 'avian', 'group', FALSE, FALSE, FALSE, NULL),
  ('10000000-0000-4000-8000-000000000102', 'ayam_petelur', 'Ayam Petelur', 'Gallus gallus domesticus', 'avian', 'group', TRUE, FALSE, FALSE, NULL),
  ('10000000-0000-4000-8000-000000000103', 'ayam_kampung', 'Ayam Kampung', 'Gallus gallus domesticus', 'avian', 'group', TRUE, FALSE, FALSE, NULL),
  ('10000000-0000-4000-8000-000000000104', 'itik', 'Itik', 'Anas platyrhynchos domesticus', 'avian', 'group', TRUE, FALSE, FALSE, NULL),
  ('10000000-0000-4000-8000-000000000105', 'bebek', 'Bebek Pedaging', 'Anas platyrhynchos / Cairina moschata', 'avian', 'group', TRUE, FALSE, FALSE, NULL),
  ('10000000-0000-4000-8000-000000000106', 'puyuh', 'Puyuh', 'Coturnix coturnix japonica', 'avian', 'group', TRUE, FALSE, FALSE, NULL),
  -- RUMINANSIA (RUMINANT)
  ('10000000-0000-4000-8000-000000000201', 'sapi_potong', 'Sapi Potong', 'Bos taurus / Bos javanicus', 'ruminant', 'individual', FALSE, FALSE, TRUE, 283),
  ('10000000-0000-4000-8000-000000000202', 'sapi_perah', 'Sapi Perah', 'Bos taurus', 'ruminant', 'individual', FALSE, TRUE, TRUE, 280),
  ('10000000-0000-4000-8000-000000000203', 'kambing', 'Kambing', 'Capra aegagrus hircus', 'ruminant', 'individual', FALSE, TRUE, TRUE, 150),
  ('10000000-0000-4000-8000-000000000204', 'domba', 'Domba', 'Ovis aries', 'ruminant', 'individual', FALSE, FALSE, TRUE, 148),
  ('10000000-0000-4000-8000-000000000205', 'kerbau', 'Kerbau', 'Bubalus bubalis', 'ruminant', 'individual', FALSE, TRUE, TRUE, 310),
  -- MONOGASTRIK NON-UNGGAS (NON-AVIAN MONOGASTRIC)
  ('10000000-0000-4000-8000-000000000301', 'babi', 'Babi', 'Sus scrofa domesticus', 'monogastric', 'hybrid', FALSE, FALSE, TRUE, 114),
  ('10000000-0000-4000-8000-000000000302', 'kelinci', 'Kelinci', 'Oryctolagus cuniculus', 'monogastric', 'hybrid', FALSE, FALSE, TRUE, 31)
ON CONFLICT (code) DO UPDATE SET
  name = EXCLUDED.name,
  livestock_group = EXCLUDED.livestock_group,
  supports_egg_production = EXCLUDED.supports_egg_production,
  supports_milk_production = EXCLUDED.supports_milk_production,
  supports_individual_reproduction = EXCLUDED.supports_individual_reproduction,
  default_gestation_days = EXCLUDED.default_gestation_days;

-- 3. BREEDS (Ras & Strain Utama)
INSERT INTO public.breeds (id, species_id, code, name, origin) VALUES
  ('11000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000101', 'cobb_500', 'Cobb 500', 'Cobb-Vantress'),
  ('11000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000101', 'ross_308', 'Ross 308', 'Aviagen'),
  ('11000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000102', 'lohmann_brown', 'Lohmann Brown', 'Jerman'),
  ('11000000-0000-4000-8000-000000000004', '10000000-0000-4000-8000-000000000102', 'isa_brown', 'ISA Brown', 'Hendrix Genetics'),
  ('11000000-0000-4000-8000-000000000005', '10000000-0000-4000-8000-000000000103', 'kub_1', 'Ayam KUB-1 Balitbangtan', 'Indonesia'),
  ('11000000-0000-4000-8000-000000000006', '10000000-0000-4000-8000-000000000104', 'mojosari', 'Itik Mojosari', 'Jawa Timur'),
  ('11000000-0000-4000-8000-000000000007', '10000000-0000-4000-8000-000000000105', 'peking', 'Bebek Peking', 'Tiongkok'),
  ('11000000-0000-4000-8000-000000000008', '10000000-0000-4000-8000-000000000106', 'coturnix', 'Puyuh Jepang', 'Jepang'),
  ('11000000-0000-4000-8000-000000000009', '10000000-0000-4000-8000-000000000201', 'limousin', 'Limousin', 'Prancis'),
  ('11000000-0000-4000-8000-000000000010', '10000000-0000-4000-8000-000000000201', 'sapi_bali', 'Sapi Bali', 'Indonesia'),
  ('11000000-0000-4000-8000-000000000011', '10000000-0000-4000-8000-000000000202', 'fh', 'Friesian Holstein (FH)', 'Belanda'),
  ('11000000-0000-4000-8000-000000000012', '10000000-0000-4000-8000-000000000203', 'pe_etawa', 'Peranakan Etawa (PE)', 'Indonesia'),
  ('11000000-0000-4000-8000-000000000013', '10000000-0000-4000-8000-000000000203', 'boer', 'Kambing Boer', 'Afrika Selatan'),
  ('11000000-0000-4000-8000-000000000014', '10000000-0000-4000-8000-000000000204', 'domba_garut', 'Domba Garut', 'Jawa Barat'),
  ('11000000-0000-4000-8000-000000000015', '10000000-0000-4000-8000-000000000205', 'kerbau_toraja', 'Kerbau Lumpur / Belang', 'Sulawesi Selatan'),
  ('11000000-0000-4000-8000-000000000016', '10000000-0000-4000-8000-000000000301', 'landrace', 'Landrace', 'Denmark'),
  ('11000000-0000-4000-8000-000000000017', '10000000-0000-4000-8000-000000000301', 'yorkshire', 'Yorkshire (Large White)', 'Inggris'),
  ('11000000-0000-4000-8000-000000000018', '10000000-0000-4000-8000-000000000302', 'nzw', 'New Zealand White', 'Selandia Baru'),
  ('11000000-0000-4000-8000-000000000019', '10000000-0000-4000-8000-000000000302', 'rex', 'Kelinci Rex', 'Prancis')
ON CONFLICT (species_id, code) DO NOTHING;

-- 4. PRODUCTION TYPES
INSERT INTO public.production_types (id, code, name, livestock_group, primary_output_unit, description) VALUES
  ('12000000-0000-4000-8000-000000000001', 'broiler_meat', 'Pemeliharaan Pedaging Unggas', 'avian', 'kg', 'Produksi daging unggas berbasis bobot hidup panen'),
  ('12000000-0000-4000-8000-000000000002', 'layer_eggs', 'Produksi Telur Konsumsi', 'avian', 'butir', 'Produksi telur harian berbasis HDP dan butir layak jual'),
  ('12000000-0000-4000-8000-000000000003', 'ruminant_fattening', 'Penggemukan Ruminansia', 'ruminant', 'kg', 'Penggemukan sapi/kambing/domba berbasis ADG dan bobot hidup'),
  ('12000000-0000-4000-8000-000000000004', 'dairy_milk', 'Produksi Susu Perah', 'ruminant', 'liter', 'Produksi susu segar harian per ekor laktasi'),
  ('12000000-0000-4000-8000-000000000005', 'monogastric_breeding', 'Pembibitan Monogastrik', 'monogastric', 'ekor', 'Produksi anakan sapih berkualitas'),
  ('12000000-0000-4000-8000-000000000006', 'monogastric_fattening', 'Penggemukan Monogastrik', 'monogastric', 'kg', 'Pembesaran dan penggemukan babi/kelinci berbasis bobot hidup')
ON CONFLICT (code) DO NOTHING;

-- 5. MASTER KATEGORI KEUANGAN STANDAR (farm_id NULL = kategori sistem)
INSERT INTO public.financial_categories (id, farm_id, code, name, flow_type, cost_behavior, cost_traceability, is_inventory_purchase) VALUES
  -- Pendapatan
  ('13000000-0000-4000-8000-000000000001', NULL, 'inc_livestock_sale', 'Penjualan Ternak Hidup', 'income', NULL, NULL, FALSE),
  ('13000000-0000-4000-8000-000000000002', NULL, 'inc_egg_sale', 'Penjualan Telur', 'income', NULL, NULL, FALSE),
  ('13000000-0000-4000-8000-000000000003', NULL, 'inc_milk_sale', 'Penjualan Susu Segar', 'income', NULL, NULL, FALSE),
  ('13000000-0000-4000-8000-000000000004', NULL, 'inc_byproduct', 'Penjualan Pupuk Kompos & Hasil Samping', 'income', NULL, NULL, FALSE),
  ('13000000-0000-4000-8000-000000000005', NULL, 'inc_other', 'Pendapatan Tambahan Lainnya', 'income', NULL, NULL, FALSE),
  -- Pengeluaran (Perhatikan is_inventory_purchase = TRUE untuk pembelian stok agar tidak hitung ganda di HPP!)
  ('13000000-0000-4000-8000-000000000101', NULL, 'exp_seed_purchase', 'Pembelian DOC / Bibit / Bakalan Ternak', 'expense', 'variable', 'direct', FALSE),
  ('13000000-0000-4000-8000-000000000102', NULL, 'exp_feed_stock_purchase', 'Pembelian Stok Pakan (Masuk Persediaan)', 'expense', 'variable', 'direct', TRUE),
  ('13000000-0000-4000-8000-000000000103', NULL, 'exp_med_stock_purchase', 'Pembelian Stok Obat & Vaksin (Masuk Persediaan)', 'expense', 'variable', 'direct', TRUE),
  ('13000000-0000-4000-8000-000000000104', NULL, 'exp_direct_vet', 'Jasa Medik Veteriner & IB Langsung', 'expense', 'variable', 'direct', FALSE),
  ('13000000-0000-4000-8000-000000000105', NULL, 'exp_labor_fixed', 'Gaji Tenaga Kerja Kandang Tetap', 'expense', 'fixed', 'indirect', FALSE),
  ('13000000-0000-4000-8000-000000000106', NULL, 'exp_electricity', 'Listrik & Pemanas Kandang', 'expense', 'variable', 'indirect', FALSE),
  ('13000000-0000-4000-8000-000000000107', NULL, 'exp_water', 'Air Bersih & Sanitasi', 'expense', 'variable', 'indirect', FALSE),
  ('13000000-0000-4000-8000-000000000108', NULL, 'exp_barn_maintenance', 'Perawatan Kandang & Penyusutan Fasilitas', 'expense', 'fixed', 'indirect', FALSE),
  ('13000000-0000-4000-8000-000000000109', NULL, 'exp_transport', 'Transportasi & Distribusi', 'expense', 'variable', 'indirect', FALSE),
  ('13000000-0000-4000-8000-000000000110', NULL, 'exp_other_ops', 'Biaya Operasional Lainnya', 'expense', 'fixed', 'indirect', FALSE)
ON CONFLICT (id) DO NOTHING;

-- ============================================================================
-- 6. DEMO USERS & PROFILES (UNTUK MODE DEMONSTRASI LOKAL & UJI RLS)
-- ============================================================================

INSERT INTO auth.users (id, email, encrypted_password, raw_user_meta_data) VALUES
  ('20000000-0000-4000-8000-000000000001', 'budi.santoso@demo.farmtrack.id', 'demo:FarmTrack2026!', '{"full_name":"Dr. Ir. Budi Santoso","is_demo":true}'::jsonb),
  ('20000000-0000-4000-8000-000000000002', 'siti.aisyah@demo.farmtrack.id', 'demo:FarmTrack2026!', '{"full_name":"Siti Aisyah, S.Pt.","is_demo":true}'::jsonb),
  ('20000000-0000-4000-8000-000000000003', 'rahmat.hidayat@demo.farmtrack.id', 'demo:FarmTrack2026!', '{"full_name":"Rahmat Hidayat","is_demo":true}'::jsonb),
  ('20000000-0000-4000-8000-000000000004', 'drh.andi@demo.farmtrack.id', 'demo:FarmTrack2026!', '{"full_name":"drh. Andi Pratama","is_demo":true}'::jsonb),
  ('20000000-0000-4000-8000-000000000005', 'mahasiswa@demo.farmtrack.id', 'demo:FarmTrack2026!', '{"full_name":"Nadira Putri (Mahasiswa)","is_demo":true}'::jsonb),
  ('20000000-0000-4000-8000-000000000006', 'hasan.basri@demo.farmtrack.id', 'demo:FarmTrack2026!', '{"full_name":"H. Hasan Basri","is_demo":true}'::jsonb)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.profiles (id, email, full_name, phone, preferred_timezone) VALUES
  ('20000000-0000-4000-8000-000000000001', 'budi.santoso@demo.farmtrack.id', 'Dr. Ir. Budi Santoso', '081241001101', 'Asia/Makassar'),
  ('20000000-0000-4000-8000-000000000002', 'siti.aisyah@demo.farmtrack.id', 'Siti Aisyah, S.Pt.', '081241001102', 'Asia/Makassar'),
  ('20000000-0000-4000-8000-000000000003', 'rahmat.hidayat@demo.farmtrack.id', 'Rahmat Hidayat', '081241001103', 'Asia/Makassar'),
  ('20000000-0000-4000-8000-000000000004', 'drh.andi@demo.farmtrack.id', 'drh. Andi Pratama', '081241001104', 'Asia/Makassar'),
  ('20000000-0000-4000-8000-000000000005', 'mahasiswa@demo.farmtrack.id', 'Nadira Putri (Mahasiswa)', '081241001105', 'Asia/Makassar'),
  ('20000000-0000-4000-8000-000000000006', 'hasan.basri@demo.farmtrack.id', 'H. Hasan Basri', '081241001106', 'Asia/Makassar')
ON CONFLICT (id) DO NOTHING;

-- ============================================================================
-- 7. PETERNAKAN DEMONSTRASI (is_demo = TRUE)
-- ============================================================================

INSERT INTO public.farms (id, code, name, owner_name, owner_user_id, address, province, regency_city, district, village, contact_phone, area_sqm, is_active, is_demo, created_by) VALUES
  (
    '30000000-0000-4000-8000-000000000001',
    'FT-MAROS-01',
    'Peternakan Terpadu Nusantara (DEMO)',
    'Dr. Ir. Budi Santoso',
    '20000000-0000-4000-8000-000000000001',
    'Jl. Poros Bantimurung KM 7, Dusun Pakalu',
    'Sulawesi Selatan',
    'Kabupaten Maros',
    'Tanralili',
    'Lekopancing',
    '0411-889120',
    24500.00,
    TRUE,
    TRUE,
    '20000000-0000-4000-8000-000000000001'
  ),
  (
    '30000000-0000-4000-8000-000000000002',
    'FT-GOWA-02',
    'Unit Ternak Mandiri Gowa (DEMO)',
    'H. Hasan Basri',
    '20000000-0000-4000-8000-000000000006',
    'Jl. Malino KM 19, Lembanna',
    'Sulawesi Selatan',
    'Kabupaten Gowa',
    'Bontomarannu',
    'Pakatto',
    '0411-862340',
    12000.00,
    TRUE,
    TRUE,
    '20000000-0000-4000-8000-000000000006'
  )
ON CONFLICT (id) DO NOTHING;

UPDATE public.profiles SET default_farm_id = '30000000-0000-4000-8000-000000000001'
WHERE id IN (
  '20000000-0000-4000-8000-000000000001',
  '20000000-0000-4000-8000-000000000002',
  '20000000-0000-4000-8000-000000000003',
  '20000000-0000-4000-8000-000000000004',
  '20000000-0000-4000-8000-000000000005'
);

UPDATE public.profiles SET default_farm_id = '30000000-0000-4000-8000-000000000002'
WHERE id = '20000000-0000-4000-8000-000000000006';

-- Keanggotaan Farm 1 (5 pengguna dengan peran berbeda) & Farm 2 (isolasi lintas peternakan + Budi sebagai administrator tamu)
INSERT INTO public.farm_members (id, farm_id, user_id, role_code, is_active) VALUES
  ('31000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001', 'owner', TRUE),
  ('31000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000002', 'manager', TRUE),
  ('31000000-0000-4000-8000-000000000003', '30000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000003', 'operator', TRUE),
  ('31000000-0000-4000-8000-000000000004', '30000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000004', 'technical_staff', TRUE),
  ('31000000-0000-4000-8000-000000000005', '30000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000005', 'viewer', TRUE),
  ('31000000-0000-4000-8000-000000000006', '30000000-0000-4000-8000-000000000002', '20000000-0000-4000-8000-000000000006', 'owner', TRUE)
ON CONFLICT (farm_id, user_id) DO NOTHING;

-- 8. LOKASI & AREA PETERNAKAN
INSERT INTO public.farm_locations (id, farm_id, code, name, location_type, description, area_sqm) VALUES
  ('32000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', 'ZONA-U1', 'Blok Kandang Unggas Biosekuriti', 'housing_zone', 'Area khusus broiler, layer, dan itik dengan footbath desinfektan', 6500),
  ('32000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000001', 'ZONA-R1', 'Blok Ruminansia & Pemerahan', 'housing_zone', 'Stall sapi perah, paddock sapi potong, dan kandang panggung kambing/domba', 9500),
  ('32000000-0000-4000-8000-000000000003', '30000000-0000-4000-8000-000000000001', 'ZONA-M1', 'Blok Monogastrik Terpisah', 'housing_zone', 'Unit pembibitan/penggemukan babi dan rumah hutch kelinci', 4000),
  ('32000000-0000-4000-8000-000000000004', '30000000-0000-4000-8000-000000000001', 'GDG-PKN', 'Gudang Penyimpanan Pakan & Silase', 'feed_storage', 'Gudang palet kering berventilasi dan silo silase', 1800),
  ('32000000-0000-4000-8000-000000000005', '30000000-0000-4000-8000-000000000001', 'KRNT-OBT', 'Instalasi Karantina & Ruang Obat/Vaksin', 'quarantine_area', 'Dilengkapi lemari pendingin vaksin 2-8°C dan kandang isolasi', 750),
  ('32000000-0000-4000-8000-000000000006', '30000000-0000-4000-8000-000000000002', 'GOWA-Z1', 'Zona Penggemukan Sapi Gowa', 'housing_zone', 'Kandang koloni sapi Bali Gowa', 5000)
ON CONFLICT (farm_id, code) DO NOTHING;

-- 9. KANDANG DAN UNIT PEMELIHARAAN
INSERT INTO public.housing_units (id, farm_id, location_id, code, name, housing_type, capacity, status, allowed_livestock_groups, notes, is_demo) VALUES
  ('33000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', '32000000-0000-4000-8000-000000000001', 'KDG-BR-01', 'Closed House Broiler 01', 'closed_house', 2500, 'active', ARRAY['avian'], 'Sistem tunnel ventilation + nipple drinker otomatis', TRUE),
  ('33000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000001', '32000000-0000-4000-8000-000000000001', 'KDG-LY-01', 'Battery Cage Layer 01', 'battery_cage', 1200, 'active', ARRAY['avian'], 'Baterai galvanis 3 tingkat khusus ayam petelur produksi', TRUE),
  ('33000000-0000-4000-8000-000000000003', '30000000-0000-4000-8000-000000000001', '32000000-0000-4000-8000-000000000001', 'KDG-IT-01', 'Kandang Ren Itik Petelur 01', 'postal_litter', 400, 'active', ARRAY['avian'], 'Litter sekam kering + akses kolam minum dangkal', TRUE),
  ('33000000-0000-4000-8000-000000000004', '30000000-0000-4000-8000-000000000001', '32000000-0000-4000-8000-000000000002', 'KDG-SP-01', 'Stall Individu Sapi Perah & Potong', 'individual_stall', 24, 'active', ARRAY['ruminant'], 'Dilengkapi portable milking machine dan headlock', TRUE),
  ('33000000-0000-4000-8000-000000000005', '30000000-0000-4000-8000-000000000001', '32000000-0000-4000-8000-000000000002', 'KDG-KD-01', 'Kandang Panggung Kambing & Domba', 'colony_pen', 60, 'active', ARRAY['ruminant'], 'Lantai kayu berjarak 1,5 cm di atas tanah 1,2 meter', TRUE),
  ('33000000-0000-4000-8000-000000000006', '30000000-0000-4000-8000-000000000001', '32000000-0000-4000-8000-000000000003', 'KDG-BB-01', 'Unit Farrowing & Grower Babi 01', 'maternity_pen', 50, 'active', ARRAY['monogastric'], 'Memiliki farrowing crate indukan dan pen pembesaran', TRUE),
  ('33000000-0000-4000-8000-000000000007', '30000000-0000-4000-8000-000000000001', '32000000-0000-4000-8000-000000000003', 'KDG-KL-01', 'Rumah Hutch Kelinci Bertingkat', 'hutch', 120, 'active', ARRAY['monogastric'], 'Kandang kawat galvanis dengan kotak sarang beranak', TRUE),
  ('33000000-0000-4000-8000-000000000008', '30000000-0000-4000-8000-000000000002', '32000000-0000-4000-8000-000000000006', 'GOWA-K01', 'Kandang Sapi Bali Gowa 01', 'individual_stall', 20, 'active', ARRAY['ruminant'], 'Kandang milik Farm Gowa untuk pengujian isolasi RLS', TRUE)
ON CONFLICT (farm_id, code) DO NOTHING;

-- 10. SIKLUS PRODUKSI
INSERT INTO public.production_cycles (id, farm_id, code, name, livestock_group, production_type_id, start_date, target_harvest_date, status, is_demo) VALUES
  ('34000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', 'CYC-BR-2026-Q4', 'Siklus Broiler Q4 2026', 'avian', '12000000-0000-4000-8000-000000000001', '2026-11-20', '2026-12-25', 'active', TRUE),
  ('34000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000001', 'CYC-LY-2026', 'Siklus Produksi Layer 2026', 'avian', '12000000-0000-4000-8000-000000000002', '2026-06-01', '2027-08-01', 'active', TRUE),
  ('34000000-0000-4000-8000-000000000003', '30000000-0000-4000-8000-000000000001', 'CYC-SP-LAKT-26', 'Siklus Laktasi Sapi Perah 2026', 'ruminant', '12000000-0000-4000-8000-000000000004', '2026-04-01', '2027-02-01', 'active', TRUE),
  ('34000000-0000-4000-8000-000000000004', '30000000-0000-4000-8000-000000000001', 'CYC-MN-2026-H2', 'Siklus Pembesaran Monogastrik H2 2026', 'monogastric', '12000000-0000-4000-8000-000000000006', '2026-09-15', '2027-01-30', 'active', TRUE)
ON CONFLICT (farm_id, code) DO NOTHING;

-- 11. KELOMPOK / BATCH TERNAK (UNGGAS & KELOMPOK MONOGASTRIK)
INSERT INTO public.animal_groups (id, farm_id, species_id, breed_id, production_type_id, cycle_id, housing_unit_id, code, name, group_classification, origin_source, supplier_name, entry_date, initial_age_days, initial_population, current_population, initial_avg_weight_kg, seed_unit_price, target_harvest_date, target_harvest_weight_kg, status, notes, is_demo) VALUES
  (
    '35000000-0000-4000-8000-000000000001',
    '30000000-0000-4000-8000-000000000001',
    '10000000-0000-4000-8000-000000000101',
    '11000000-0000-4000-8000-000000000001',
    '12000000-0000-4000-8000-000000000001',
    '34000000-0000-4000-8000-000000000001',
    '33000000-0000-4000-8000-000000000001',
    'BATCH-BR-2611',
    'Batch Broiler Cobb 500 Nov-Des 2026',
    'batch',
    'DOC Grade Platinum Hatchery Makassar',
    'PT Charoen Bibit Sulawesi',
    '2026-11-20',
    1,
    2000,
    1948,
    0.0420,
    8500.00,
    '2026-12-25',
    2.150,
    'active',
    'DOC seragam dengan vaksin Marek & ND-IB dari hatchery',
    TRUE
  ),
  (
    '35000000-0000-4000-8000-000000000002',
    '30000000-0000-4000-8000-000000000001',
    '10000000-0000-4000-8000-000000000102',
    '11000000-0000-4000-8000-000000000003',
    '12000000-0000-4000-8000-000000000002',
    '34000000-0000-4000-8000-000000000002',
    '33000000-0000-4000-8000-000000000002',
    'BATCH-LY-2606',
    'Flock Layer Lohmann Brown Produksi Puncak',
    'batch',
    'Pullet Siap Bertelur 16 Minggu',
    'CV Pullet Prima Sidrap',
    '2026-06-01',
    112,
    1000,
    985,
    1.4200,
    78000.00,
    '2027-08-01',
    NULL,
    'active',
    'Fase puncak produksi telur (umur 44 minggu pada Des 2026)',
    TRUE
  ),
  (
    '35000000-0000-4000-8000-000000000003',
    '30000000-0000-4000-8000-000000000001',
    '10000000-0000-4000-8000-000000000104',
    '11000000-0000-4000-8000-000000000006',
    '12000000-0000-4000-8000-000000000002',
    '34000000-0000-4000-8000-000000000002',
    '33000000-0000-4000-8000-000000000003',
    'BATCH-IT-2608',
    'Kelompok Itik Mojosari Petelur',
    'batch',
    'Dara Itik Mojosari 20 Minggu',
    'Kelompok Tani Pinrang',
    '2026-08-10',
    140,
    300,
    296,
    1.4800,
    68000.00,
    NULL,
    NULL,
    'active',
    'Produksi telur itik konsumsi dan telur asin',
    TRUE
  ),
  (
    '35000000-0000-4000-8000-000000000004',
    '30000000-0000-4000-8000-000000000001',
    '10000000-0000-4000-8000-000000000301',
    '11000000-0000-4000-8000-000000000016',
    '12000000-0000-4000-8000-000000000006',
    '34000000-0000-4000-8000-000000000004',
    '33000000-0000-4000-8000-000000000006',
    'GRP-BB-FIN01',
    'Kelompok Penggemukan Babi Landrace Grower-Finisher',
    'penggemukan',
    'Hasil Sapihan Induk Internal',
    'Internal Farm',
    '2026-10-01',
    35,
    20,
    19,
    8.5000,
    650000.00,
    '2027-01-25',
    95.000,
    'active',
    'Kelompok sapihan seragam dari 2 induk Landrace',
    TRUE
  ),
  (
    '35000000-0000-4000-8000-000000000005',
    '30000000-0000-4000-8000-000000000001',
    '10000000-0000-4000-8000-000000000302',
    '11000000-0000-4000-8000-000000000018',
    '12000000-0000-4000-8000-000000000006',
    '34000000-0000-4000-8000-000000000004',
    '33000000-0000-4000-8000-000000000007',
    'GRP-KL-SAP01',
    'Kelompok Anakan Sapih Kelinci NZW',
    'pembesaran',
    'Kelahiran Internal Hutch M2',
    'Internal Farm',
    '2026-11-10',
    35,
    28,
    27,
    0.6200,
    45000.00,
    '2027-01-10',
    2.400,
    'active',
    'Kelinci pedaging NZW pasca-sapih',
    TRUE
  )
ON CONFLICT (farm_id, code) DO NOTHING;

-- 12. TERNAK INDIVIDU (RUMINANSIA & MONOGASTRIK INDUKAN/PEJANTAN + FARM 2)
INSERT INTO public.animals (id, farm_id, species_id, breed_id, group_id, cycle_id, housing_unit_id, animal_code, ear_tag, name, sex, birth_date, entry_date, origin_type, origin_source, initial_weight_kg, current_weight_kg, color_markings, dam_code, sire_code, production_stage, status, purchase_price, notes, is_demo) VALUES
  -- Ruminansia Farm 1
  ('36000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000202', '11000000-0000-4000-8000-000000000011', NULL, '34000000-0000-4000-8000-000000000003', '33000000-0000-4000-8000-000000000004', 'SP-FH-001', 'ET-7301-001', 'Melati', 'female', '2022-05-12', '2024-01-15', 'purchase', 'Koperasi Susu Enrekang', 410.0, 488.5, 'Hitam putih belang simetris, bintang dahi', 'FH-IND-88', 'BIB-LEMBU-102', 'laktasi', 'active', 24500000, 'Induk sapi perah laktasi ke-2 produksi tinggi', TRUE),
  ('36000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000202', '11000000-0000-4000-8000-000000000011', NULL, '34000000-0000-4000-8000-000000000003', '33000000-0000-4000-8000-000000000004', 'SP-FH-002', 'ET-7301-002', 'Cempaka', 'female', '2023-02-20', '2024-06-10', 'purchase', 'Koperasi Susu Enrekang', 385.0, 462.0, 'Dominan hitam kaki bawah putih', 'FH-IND-94', 'BIB-LEMBU-109', 'laktasi', 'active', 23000000, 'Induk sapi perah laktasi ke-1 stabil', TRUE),
  ('36000000-0000-4000-8000-000000000003', '30000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000201', '11000000-0000-4000-8000-000000000009', NULL, NULL, '33000000-0000-4000-8000-000000000004', 'PT-LIM-001', 'ET-7302-001', 'Bima', 'male', '2024-08-10', '2026-07-01', 'purchase', 'Pasar Ternak Bone', 310.0, 456.0, 'Cokelat merah merata tanpa tanduk', 'LIM-BONE-12', 'BIB-SGSR-44', 'penggemukan', 'active', 18500000, 'Sapi potong Limousin penggemukan intensif', TRUE),
  ('36000000-0000-4000-8000-000000000004', '30000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000201', '11000000-0000-4000-8000-000000000010', NULL, NULL, '33000000-0000-4000-8000-000000000004', 'PT-BAL-002', 'ET-7302-002', 'Srikandi', 'female', '2023-04-05', '2025-03-10', 'purchase', 'BPTU Sapi Bali', 235.0, 312.0, 'Merah bata, kaos kaki putih keempat kaki, cermin pantat putih', 'BALI-41', 'BALI-09', 'indukan', 'active', 13500000, 'Indukan sapi Bali bunting 5 bulan', TRUE),
  ('36000000-0000-4000-8000-000000000005', '30000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000203', '11000000-0000-4000-8000-000000000012', NULL, NULL, '33000000-0000-4000-8000-000000000005', 'KB-PE-001', 'ET-7303-001', 'Kemuning', 'female', '2024-01-18', '2025-05-01', 'purchase', 'Peternak Kaligesing', 32.0, 46.5, 'Kepala hitam telinga panjang melipat, badan putih bersih', 'PE-KG-19', 'PE-KG-02', 'laktasi', 'active', 4200000, 'Kambing PE perah produksi susu harian', TRUE),
  ('36000000-0000-4000-8000-000000000006', '30000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000204', '11000000-0000-4000-8000-000000000014', NULL, NULL, '33000000-0000-4000-8000-000000000005', 'DM-GRT-001', 'ET-7304-001', 'Satria', 'male', '2024-09-10', '2025-11-15', 'purchase', 'Sentra Domba Garut', 28.0, 52.0, 'Putih belang hitam di lingkar mata, tanduk melingkar kuat', 'GRT-11', 'GRT-03', 'pejantan', 'active', 5500000, 'Pejantan unggul pemacek domba', TRUE),
  -- Monogastrik Individu (Indukan & Pejantan Babi & Kelinci)
  ('36000000-0000-4000-8000-000000000007', '30000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000301', '11000000-0000-4000-8000-000000000016', NULL, '34000000-0000-4000-8000-000000000004', '33000000-0000-4000-8000-000000000006', 'BB-IND-001', 'ET-7401-001', 'Sow Landrace A1', 'female', '2024-03-10', '2024-10-01', 'purchase', 'Breeding Farm Toraja', 92.0, 178.0, 'Putih merah muda panjang, telinga terkulai ke depan', 'LR-TRJ-08', 'LR-TRJ-01', 'indukan', 'active', 6800000, 'Indukan babi paritas ke-3 produktif', TRUE),
  ('36000000-0000-4000-8000-000000000008', '30000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000301', '11000000-0000-4000-8000-000000000017', NULL, '34000000-0000-4000-8000-000000000004', '33000000-0000-4000-8000-000000000006', 'BB-PJN-001', 'ET-7401-002', 'Boar Yorkshire Y1', 'male', '2024-01-22', '2024-10-01', 'purchase', 'Breeding Farm Toraja', 105.0, 212.0, 'Putih tegap telinga tegak', 'YK-TRJ-04', 'YK-TRJ-01', 'pejantan', 'active', 7900000, 'Pejantan pemacek aktif', TRUE),
  ('36000000-0000-4000-8000-000000000009', '30000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000302', '11000000-0000-4000-8000-000000000018', NULL, '34000000-0000-4000-8000-000000000004', '33000000-0000-4000-8000-000000000007', 'KL-IND-001', 'TAT-KL-01', 'Doe NZW-01', 'female', '2025-07-12', '2025-11-01', 'purchase', 'Unit Bibit Kelinci Lembang', 3.10, 4.35, 'Bulu putih albino bersih mata merah muda', 'NZW-LBG-12', 'NZW-LBG-03', 'indukan', 'active', 380000, 'Indukan kelinci NZW litter size rata-rata 8-9 ekor', TRUE),
  ('36000000-0000-4000-8000-000000000010', '30000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000302', '11000000-0000-4000-8000-000000000018', NULL, '34000000-0000-4000-8000-000000000004', '33000000-0000-4000-8000-000000000007', 'KL-PJN-001', 'TAT-KL-02', 'Buck NZW-01', 'male', '2025-06-05', '2025-11-01', 'purchase', 'Unit Bibit Kelinci Lembang', 3.30, 4.60, 'Putih bersih postur kompak', 'NZW-LBG-05', 'NZW-LBG-01', 'pejantan', 'active', 420000, 'Pejantan kelinci NZW', TRUE),
  -- Ternak milik Farm 2 (Gowa) untuk memverifikasi isolasi antarpeternakan
  ('36000000-0000-4000-8000-000000000099', '30000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000201', '11000000-0000-4000-8000-000000000010', NULL, NULL, '33000000-0000-4000-8000-000000000008', 'GOWA-SAPI-01', 'ET-GOWA-01', 'Karaeng', 'male', '2024-05-01', '2026-01-10', 'purchase', 'Pasar Gowa', 250.0, 340.0, 'Cokelat tua kehitaman', NULL, NULL, 'penggemukan', 'active', 15000000, 'Ternak privat Farm Gowa', TRUE)
ON CONFLICT (farm_id, animal_code) DO NOTHING;

-- 13. EVENT POPULASI (JEJAK PERUBAHAN POPULASI KELOMPOK)
INSERT INTO public.population_events (id, farm_id, group_id, housing_unit_id, event_date, event_type, quantity, total_weight_kg, cause_or_reason, notes, recorded_by) VALUES
  ('37000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', '35000000-0000-4000-8000-000000000001', '33000000-0000-4000-8000-000000000001', '2026-11-20', 'initial', 2000, 84.000, 'Chick-in DOC Broiler Cobb 500', 'Populasi awal masuk kandang', '20000000-0000-4000-8000-000000000003'),
  ('37000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000001', '35000000-0000-4000-8000-000000000001', '33000000-0000-4000-8000-000000000001', '2026-11-27', 'mortality', 18, 3.240, 'Adaptasi minggu pertama (brooding)', 'Deplesi normal minggu ke-1', '20000000-0000-4000-8000-000000000003'),
  ('37000000-0000-4000-8000-000000000003', '30000000-0000-4000-8000-000000000001', '35000000-0000-4000-8000-000000000001', '33000000-0000-4000-8000-000000000001', '2026-12-08', 'mortality', 14, 13.720, 'Tekanan panas siang hari', 'Kipas tambahan telah diaktifkan', '20000000-0000-4000-8000-000000000003'),
  ('37000000-0000-4000-8000-000000000004', '30000000-0000-4000-8000-000000000001', '35000000-0000-4000-8000-000000000001', '33000000-0000-4000-8000-000000000001', '2026-12-14', 'cull', 20, 29.000, 'Seleksi ayam kerdil (culling)', 'Dipisahkan dari populasi utama', '20000000-0000-4000-8000-000000000003'),
  ('37000000-0000-4000-8000-000000000005', '30000000-0000-4000-8000-000000000001', '35000000-0000-4000-8000-000000000002', '33000000-0000-4000-8000-000000000002', '2026-06-01', 'initial', 1000, 1420.000, 'Pullet masuk baterai produksi', 'Awal siklus layer', '20000000-0000-4000-8000-000000000002'),
  ('37000000-0000-4000-8000-000000000006', '30000000-0000-4000-8000-000000000001', '35000000-0000-4000-8000-000000000002', '33000000-0000-4000-8000-000000000002', '2026-12-05', 'mortality', 15, 28.500, 'Akumulasi deplesi s.d. Des 2026', 'Mortalitas rendah 1,5%', '20000000-0000-4000-8000-000000000003'),
  ('37000000-0000-4000-8000-000000000007', '30000000-0000-4000-8000-000000000001', '35000000-0000-4000-8000-000000000003', '33000000-0000-4000-8000-000000000003', '2026-08-10', 'initial', 300, 444.000, 'Masuk itik dara Mojosari', 'Awal kelompok itik', '20000000-0000-4000-8000-000000000002'),
  ('37000000-0000-4000-8000-000000000008', '30000000-0000-4000-8000-000000000001', '35000000-0000-4000-8000-000000000003', '33000000-0000-4000-8000-000000000003', '2026-11-18', 'mortality', 4, 6.200, 'Deplesi pemeliharaan', NULL, '20000000-0000-4000-8000-000000000003'),
  ('37000000-0000-4000-8000-000000000009', '30000000-0000-4000-8000-000000000001', '35000000-0000-4000-8000-000000000004', '33000000-0000-4000-8000-000000000006', '2026-10-01', 'initial', 20, 170.000, 'Transfer sapihan masuk pen grower', '20 ekor anak babi sapih', '20000000-0000-4000-8000-000000000003'),
  ('37000000-0000-4000-8000-000000000010', '30000000-0000-4000-8000-000000000001', '35000000-0000-4000-8000-000000000004', '33000000-0000-4000-8000-000000000006', '2026-10-19', 'mortality', 1, 12.400, 'Enteritis pasca-sapih', '1 ekor mati telah ditangani drh.', '20000000-0000-4000-8000-000000000004'),
  ('37000000-0000-4000-8000-000000000011', '30000000-0000-4000-8000-000000000001', '35000000-0000-4000-8000-000000000005', '33000000-0000-4000-8000-000000000007', '2026-11-10', 'initial', 28, 17.360, 'Sapihan kelinci NZW', NULL, '20000000-0000-4000-8000-000000000003'),
  ('37000000-0000-4000-8000-000000000012', '30000000-0000-4000-8000-000000000001', '35000000-0000-4000-8000-000000000005', '33000000-0000-4000-8000-000000000007', '2026-11-25', 'mortality', 1, 0.850, 'Kembung ringan', NULL, '20000000-0000-4000-8000-000000000003')
ON CONFLICT (id) DO NOTHING;

-- 14. PENIMBANGAN & PERTUMBUHAN (TERPISAH ANTARA SAMPLING KELOMPOK & INDIVIDU)
INSERT INTO public.weight_records (id, farm_id, animal_id, group_id, record_date, measurement_mode, age_days, sample_size, weight_kg, min_weight_kg, max_weight_kg, height_cm, body_condition_score, weighing_method, recorded_by_name, notes) VALUES
  -- Sampling Kelompok Broiler (Minggu 0, 1, 2, 3, 4)
  ('38000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', NULL, '35000000-0000-4000-8000-000000000001', '2026-11-20', 'group_sampling', 1, 100, 0.0420, 0.0390, 0.0450, NULL, NULL, 'Timbangan digital presisi 5 titik sekat', 'Rahmat Hidayat', 'Bobot DOC chick-in'),
  ('38000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000001', NULL, '35000000-0000-4000-8000-000000000001', '2026-11-27', 'group_sampling', 8, 100, 0.1880, 0.1700, 0.2050, NULL, NULL, 'Sampling sekat 5% populasi', 'Rahmat Hidayat', 'Mencapai standar Cobb 500 minggu ke-1'),
  ('38000000-0000-4000-8000-000000000003', '30000000-0000-4000-8000-000000000001', NULL, '35000000-0000-4000-8000-000000000001', '2026-12-04', 'group_sampling', 15, 100, 0.5120, 0.4680, 0.5520, NULL, NULL, 'Sampling sekat 5% populasi', 'Rahmat Hidayat', 'Keseragaman 84%'),
  ('38000000-0000-4000-8000-000000000004', '30000000-0000-4000-8000-000000000001', NULL, '35000000-0000-4000-8000-000000000001', '2026-12-11', 'group_sampling', 22, 100, 1.0450, 0.9600, 1.1300, NULL, NULL, 'Sampling sekat 5% populasi', 'Rahmat Hidayat', 'Transisi pakan finisher lancar'),
  ('38000000-0000-4000-8000-000000000005', '30000000-0000-4000-8000-000000000001', NULL, '35000000-0000-4000-8000-000000000001', '2026-12-18', 'group_sampling', 29, 100, 1.7150, 1.5900, 1.8450, NULL, NULL, 'Sampling sekat 5% populasi', 'Rahmat Hidayat', 'On-track panen umur 35 hari'),
  -- Penimbangan Individu Sapi Potong Limousin Bima (ADG Ruminansia)
  ('38000000-0000-4000-8000-000000000006', '30000000-0000-4000-8000-000000000001', '36000000-0000-4000-8000-000000000003', NULL, '2026-07-01', 'individual', 690, 1, 310.0000, NULL, NULL, 128.0, 3.0, 'Jembatan timbang ternak digital', 'Siti Aisyah, S.Pt.', 'Bobot awal masuk penggemukan'),
  ('38000000-0000-4000-8000-000000000007', '30000000-0000-4000-8000-000000000001', '36000000-0000-4000-8000-000000000003', NULL, '2026-09-01', 'individual', 752, 1, 364.5000, NULL, NULL, 131.5, 3.5, 'Jembatan timbang ternak digital', 'Siti Aisyah, S.Pt.', 'Pertumbuhan optimal 0,88 kg/hari'),
  ('38000000-0000-4000-8000-000000000008', '30000000-0000-4000-8000-000000000001', '36000000-0000-4000-8000-000000000003', NULL, '2026-11-01', 'individual', 813, 1, 419.0000, NULL, NULL, 134.0, 3.8, 'Jembatan timbang ternak digital', 'Siti Aisyah, S.Pt.', 'Kondisi tubuh padat berotot'),
  ('38000000-0000-4000-8000-000000000009', '30000000-0000-4000-8000-000000000001', '36000000-0000-4000-8000-000000000003', NULL, '2026-12-15', 'individual', 857, 1, 456.0000, NULL, NULL, 135.5, 4.0, 'Jembatan timbang ternak digital', 'Siti Aisyah, S.Pt.', 'ADG kumulatif 0,87 kg/hari'),
  -- Penimbangan Individu Sapi Perah Melati
  ('38000000-0000-4000-8000-000000000010', '30000000-0000-4000-8000-000000000001', '36000000-0000-4000-8000-000000000001', NULL, '2026-10-15', 'individual', 1617, 1, 482.0000, NULL, NULL, 141.0, 3.2, 'Jembatan timbang ternak digital', 'Rahmat Hidayat', 'Kontrol BCS laktasi tengah'),
  ('38000000-0000-4000-8000-000000000011', '30000000-0000-4000-8000-000000000001', '36000000-0000-4000-8000-000000000001', NULL, '2026-12-15', 'individual', 1678, 1, 488.5000, NULL, NULL, 141.0, 3.3, 'Jembatan timbang ternak digital', 'Rahmat Hidayat', 'BCS ideal sapi perah produktif'),
  -- Sampling Kelompok Penggemukan Babi Landrace
  ('38000000-0000-4000-8000-000000000012', '30000000-0000-4000-8000-000000000001', NULL, '35000000-0000-4000-8000-000000000004', '2026-10-01', 'group_sampling', 35, 20, 8.5000, 7.8000, 9.4000, NULL, NULL, 'Timbangan kerangkeng babi', 'Rahmat Hidayat', 'Awal masuk pen grower'),
  ('38000000-0000-4000-8000-000000000013', '30000000-0000-4000-8000-000000000001', NULL, '35000000-0000-4000-8000-000000000004', '2026-11-10', 'group_sampling', 75, 19, 32.4000, 29.5000, 35.8000, NULL, NULL, 'Timbangan kerangkeng babi', 'Rahmat Hidayat', 'ADG ~597 g/ekor/hari'),
  ('38000000-0000-4000-8000-000000000014', '30000000-0000-4000-8000-000000000001', NULL, '35000000-0000-4000-8000-000000000004', '2026-12-16', 'group_sampling', 111, 19, 58.6000, 54.0000, 63.2000, NULL, NULL, 'Timbangan kerangkeng babi', 'Rahmat Hidayat', 'ADG meningkat ke ~727 g/ekor/hari'),
  -- Sampling Kelompok Kelinci Sapihan
  ('38000000-0000-4000-8000-000000000015', '30000000-0000-4000-8000-000000000001', NULL, '35000000-0000-4000-8000-000000000005', '2026-11-10', 'group_sampling', 35, 15, 0.6200, 0.5600, 0.6900, NULL, NULL, 'Timbangan meja digital', 'Rahmat Hidayat', 'Bobot sapih 35 hari'),
  ('38000000-0000-4000-8000-000000000016', '30000000-0000-4000-8000-000000000001', NULL, '35000000-0000-4000-8000-000000000005', '2026-12-16', 'group_sampling', 71, 15, 1.7400, 1.6100, 1.8900, NULL, NULL, 'Timbangan meja digital', 'Rahmat Hidayat', 'ADG 31,1 g/ekor/hari')
ON CONFLICT (id) DO NOTHING;

-- 15. SUPPLIERS & PERSEDIAAN (LEDGER STOK DENGAN WEIGHTED AVERAGE COST)
INSERT INTO public.suppliers (id, farm_id, code, name, category, contact_person, phone, address) VALUES
  ('39000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', 'SUP-PKN-01', 'PT Japfa Pakan Makassar', 'feed', 'Ir. Hendra Wijaya', '0411-512900', 'Kawasan Industri Makassar (KIMA)'),
  ('39000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000001', 'SUP-VET-01', 'PT Medion Vet Sulawesi', 'medicine', 'Apt. Rina Lestari', '0411-445120', 'Jl. Perintis Kemerdekaan Makassar'),
  ('39000000-0000-4000-8000-000000000003', '30000000-0000-4000-8000-000000000001', 'SUP-HJN-01', 'Koperasi Hijauan Tanralili', 'feed', 'Dg. Tola', '081355201900', 'Kec. Tanralili, Maros')
ON CONFLICT (farm_id, code) DO NOTHING;

INSERT INTO public.inventory_items (id, farm_id, location_id, default_supplier_id, code, name, item_category, unit, min_stock, current_stock, weighted_avg_cost, nearest_expiry_date, is_demo) VALUES
  ('40000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', '32000000-0000-4000-8000-000000000004', '39000000-0000-4000-8000-000000000001', 'INV-PKN-BR1', 'Pakan Jadi Broiler Starter-Finisher Crumble', 'finished_feed', 'kg', 1000.0, 2050.0, 9100.00, '2027-03-15', TRUE),
  ('40000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000001', '32000000-0000-4000-8000-000000000004', '39000000-0000-4000-8000-000000000001', 'INV-PKN-LY1', 'Konsentrat Komplit Ayam & Itik Petelur', 'finished_feed', 'kg', 800.0, 1420.0, 7950.00, '2027-02-28', TRUE),
  ('40000000-0000-4000-8000-000000000003', '30000000-0000-4000-8000-000000000001', '32000000-0000-4000-8000-000000000004', '39000000-0000-4000-8000-000000000001', 'INV-RAW-JGG', 'Jagung Kuning Giling Kering (KA 14%)', 'raw_feed', 'kg', 500.0, 1180.0, 5600.00, '2027-05-01', TRUE),
  ('40000000-0000-4000-8000-000000000004', '30000000-0000-4000-8000-000000000001', '32000000-0000-4000-8000-000000000004', '39000000-0000-4000-8000-000000000003', 'INV-RAW-SLS', 'Silase Rumput Pakchong & Indigofera', 'raw_feed', 'kg', 1500.0, 3200.0, 1150.00, '2027-06-30', TRUE),
  ('40000000-0000-4000-8000-000000000005', '30000000-0000-4000-8000-000000000001', '32000000-0000-4000-8000-000000000005', '39000000-0000-4000-8000-000000000002', 'INV-VAK-ND', 'Vaksin Medivac ND-IB (1000 Dosis/Vial)', 'vaccine', 'vial', 5.0, 3.0, 95000.00, '2027-04-10', TRUE),
  ('40000000-0000-4000-8000-000000000006', '30000000-0000-4000-8000-000000000001', '32000000-0000-4000-8000-000000000005', '39000000-0000-4000-8000-000000000002', 'INV-VIT-STR', 'Vita Stress Elektrolit & Multivitamin (100g)', 'vitamin', 'sachet', 15.0, 24.0, 18500.00, '2027-09-01', TRUE),
  ('40000000-0000-4000-8000-000000000007', '30000000-0000-4000-8000-000000000001', '32000000-0000-4000-8000-000000000005', '39000000-0000-4000-8000-000000000002', 'INV-OBT-LA', 'Oxytetracycline LA Injeksi 100 ml', 'medicine', 'botol', 4.0, 6.0, 115000.00, '2027-08-20', TRUE),
  ('40000000-0000-4000-8000-000000000008', '30000000-0000-4000-8000-000000000001', '32000000-0000-4000-8000-000000000001', NULL, 'INV-PRL-TRAY', 'Egg Tray Karton Tebal (Isi 30 Butir)', 'barn_supplies', 'lembar', 200.0, 460.0, 1600.00, NULL, TRUE)
ON CONFLICT (farm_id, code) DO NOTHING;

-- Ledger Pergerakan Stok (Sumber kebenaran saldo stok & WAC)
INSERT INTO public.inventory_transactions (id, farm_id, inventory_item_id, supplier_id, transaction_date, transaction_type, quantity, signed_quantity, unit_cost, total_cost, balance_after, wac_after, notes, created_by) VALUES
  ('41000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000001', '39000000-0000-4000-8000-000000000001', '2026-11-19', 'in_purchase', 6500.0, 6500.0, 9100.00, 59150000.00, 6500.0, 9100.00, 'Pembelian pakan broiler untuk siklus Q4 (130 sak @ 50 kg)', '20000000-0000-4000-8000-000000000002'),
  ('41000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000001', NULL, '2026-12-18', 'out_usage', 4450.0, -4450.0, 9100.00, 40495000.00, 2050.0, 9100.00, 'Akumulasi pemakaian pakan Batch Broiler BATCH-BR-2611 s.d. hari ke-29', '20000000-0000-4000-8000-000000000003'),
  ('41000000-0000-4000-8000-000000000003', '30000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000002', '39000000-0000-4000-8000-000000000001', '2026-12-01', 'in_purchase', 5000.0, 5000.0, 7950.00, 39750000.00, 5000.0, 7950.00, 'Stok pakan layer & itik Desember 2026', '20000000-0000-4000-8000-000000000002'),
  ('41000000-0000-4000-8000-000000000004', '30000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000002', NULL, '2026-12-18', 'out_usage', 3580.0, -3580.0, 7950.00, 28461000.00, 1420.0, 7950.00, 'Pemakaian pakan Layer & Itik 1-18 Des 2026', '20000000-0000-4000-8000-000000000003'),
  ('41000000-0000-4000-8000-000000000005', '30000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000005', '39000000-0000-4000-8000-000000000002', '2026-11-15', 'initial_stock', 5.0, 5.0, 95000.00, 475000.00, 5.0, 95000.00, 'Stok awal vaksin ND-IB (Perhatian: sisa kini 3 vial < min_stock 5!)', '20000000-0000-4000-8000-000000000002'),
  ('41000000-0000-4000-8000-000000000006', '30000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000005', NULL, '2026-11-24', 'out_usage', 2.0, -2.0, 95000.00, 190000.00, 3.0, 95000.00, 'Vaksinasi ND-IB Batch Broiler 2000 ekor', '20000000-0000-4000-8000-000000000004')
ON CONFLICT (id) DO NOTHING;

-- 16. MASTER BAHAN PAKAN & FORMULASI RANSUM (TERPISAH PER KELOMPOK TERNAK, DENGAN CONTOH NUTRIEN NULL)
INSERT INTO public.feed_materials (id, farm_id, supplier_id, inventory_item_id, code, name, category, unit, dry_matter_pct, energy_kcal_per_kg, tdn_pct, crude_protein_pct, crude_fiber_pct, crude_fat_pct, calcium_pct, phosphorus_pct, unit_price, supplier_name, is_demo) VALUES
  ('42000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', '39000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000001', 'FM-BR-CRUM', 'Pakan Komplit Broiler Crumble', 'pakan_jadi', 'kg', 88.0, 3100, NULL, 21.5, 4.0, 6.0, 0.95, 0.45, 9100, 'PT Japfa Pakan Makassar', TRUE),
  ('42000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000001', '39000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000002', 'FM-LY-MASH', 'Pakan Komplit Layer Produksi Mash', 'pakan_jadi', 'kg', 88.5, 2750, NULL, 18.0, 5.2, 4.2, 3.80, 0.42, 7950, 'PT Japfa Pakan Makassar', TRUE),
  ('42000000-0000-4000-8000-000000000003', '30000000-0000-4000-8000-000000000001', '39000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000003', 'FM-JGG-01', 'Jagung Kuning Giling', 'biji_bijian', 'kg', 86.5, 3350, 80.0, 8.6, 2.3, 3.9, 0.03, 0.27, 5600, 'PT Japfa Pakan Makassar', TRUE),
  ('42000000-0000-4000-8000-000000000004', '30000000-0000-4000-8000-000000000001', NULL, NULL, 'FM-DDK-01', 'Dedak Padi Halus Kualitas A', 'konsentrat', 'kg', 88.0, 2450, 66.0, 12.2, 11.5, 11.0, 0.08, 1.35, 3400, 'Penggilingan Padi Maros', TRUE),
  ('42000000-0000-4000-8000-000000000005', '30000000-0000-4000-8000-000000000001', NULL, NULL, 'FM-BKK-01', 'Bungkil Kedelai (SBM 46%)', 'sumber_protein', 'kg', 89.0, 2520, 79.0, 46.2, 5.8, 1.6, 0.30, 0.65, 10800, 'PT Japfa Pakan Makassar', TRUE),
  ('42000000-0000-4000-8000-000000000006', '30000000-0000-4000-8000-000000000001', '39000000-0000-4000-8000-000000000003', '40000000-0000-4000-8000-000000000004', 'FM-SLS-PKC', 'Silase Rumput Pakchong', 'silase', 'kg', 31.5, NULL, 61.0, 10.8, 29.4, 2.1, 0.42, 0.25, 1150, 'Koperasi Hijauan Tanralili', TRUE),
  ('42000000-0000-4000-8000-000000000007', '30000000-0000-4000-8000-000000000001', '39000000-0000-4000-8000-000000000003', NULL, 'FM-LEG-IND', 'Hijauan Leguminosa Indigofera Segar', 'leguminosa', 'kg', 24.0, NULL, 68.5, 24.2, 18.5, NULL, 1.25, 0.34, 1500, 'Koperasi Hijauan Tanralili', TRUE),
  ('42000000-0000-4000-8000-000000000008', '30000000-0000-4000-8000-000000000001', NULL, NULL, 'FM-MIN-PRX', 'Mineral Premix Ruminansia & Kalsium', 'mineral', 'kg', 98.0, NULL, NULL, NULL, NULL, NULL, 24.00, 12.00, 16000, 'PT Medion Vet Sulawesi', TRUE)
ON CONFLICT (farm_id, code) DO NOTHING;

INSERT INTO public.feed_formulations (id, farm_id, code, name, target_livestock_group, target_species_id, production_phase, target_energy_kcal, target_tdn_pct, target_protein_pct, target_max_fiber_pct, batch_size_kg, status, notes) VALUES
  ('43000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', 'FORM-RUM-LAKT', 'Ransum TMR Sapi Perah Laktasi Produksi Tinggi', 'ruminant', '10000000-0000-4000-8000-000000000202', 'Laktasi Puncak', NULL, 67.0, 16.5, 22.0, 100.0, 'active', 'Kombinasi silase Pakchong, Indigofera, jagung, dedak, SBM, dan mineral'),
  ('43000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000001', 'FORM-MON-GROW', 'Ransum Babi Grower 30-60 kg', 'monogastric', '10000000-0000-4000-8000-000000000301', 'Grower Pembesaran', 3100, NULL, 17.5, 6.0, 100.0, 'active', 'Formulasi jagung kuning, dedak padi, dan bungkil kedelai')
ON CONFLICT (farm_id, code) DO NOTHING;

INSERT INTO public.feed_formulation_items (id, formulation_id, feed_material_id, percentage, quantity_kg) VALUES
  ('43100000-0000-4000-8000-000000000001', '43000000-0000-4000-8000-000000000001', '42000000-0000-4000-8000-000000000006', 50.0, 50.0),
  ('43100000-0000-4000-8000-000000000002', '43000000-0000-4000-8000-000000000001', '42000000-0000-4000-8000-000000000007', 20.0, 20.0),
  ('43100000-0000-4000-8000-000000000003', '43000000-0000-4000-8000-000000000001', '42000000-0000-4000-8000-000000000003', 15.0, 15.0),
  ('43100000-0000-4000-8000-000000000004', '43000000-0000-4000-8000-000000000001', '42000000-0000-4000-8000-000000000004', 8.0, 8.0),
  ('43100000-0000-4000-8000-000000000005', '43000000-0000-4000-8000-000000000001', '42000000-0000-4000-8000-000000000005', 5.0, 5.0),
  ('43100000-0000-4000-8000-000000000006', '43000000-0000-4000-8000-000000000001', '42000000-0000-4000-8000-000000000008', 2.0, 2.0),
  ('43100000-0000-4000-8000-000000000007', '43000000-0000-4000-8000-000000000002', '42000000-0000-4000-8000-000000000003', 60.0, 60.0),
  ('43100000-0000-4000-8000-000000000008', '43000000-0000-4000-8000-000000000002', '42000000-0000-4000-8000-000000000004', 18.0, 18.0),
  ('43100000-0000-4000-8000-000000000009', '43000000-0000-4000-8000-000000000002', '42000000-0000-4000-8000-000000000005', 22.0, 22.0)
ON CONFLICT (formulation_id, feed_material_id) DO NOTHING;

-- 17. CATATAN PEMBERIAN PAKAN & AIR MINUM
INSERT INTO public.feed_records (id, farm_id, group_id, animal_id, housing_unit_id, feed_material_id, feed_date, feed_name, feed_category, quantity_offered_kg, quantity_leftover_kg, quantity_consumed_kg, water_consumed_liters, unit_cost, total_cost, notes, recorded_by) VALUES
  ('44000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', '35000000-0000-4000-8000-000000000001', NULL, '33000000-0000-4000-8000-000000000001', '42000000-0000-4000-8000-000000000001', '2026-12-16', 'Pakan Komplit Broiler Crumble', 'pakan_jadi', 248.0, 3.0, 245.0, 490.0, 9100, 2229500, 'Konsumsi minggu ke-4 normal', '20000000-0000-4000-8000-000000000003'),
  ('44000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000001', '35000000-0000-4000-8000-000000000001', NULL, '33000000-0000-4000-8000-000000000001', '42000000-0000-4000-8000-000000000001', '2026-12-17', 'Pakan Komplit Broiler Crumble', 'pakan_jadi', 256.0, 2.5, 253.5, 512.0, 9100, 2306850, 'Nafsu makan baik', '20000000-0000-4000-8000-000000000003'),
  ('44000000-0000-4000-8000-000000000003', '30000000-0000-4000-8000-000000000001', '35000000-0000-4000-8000-000000000001', NULL, '33000000-0000-4000-8000-000000000001', '42000000-0000-4000-8000-000000000001', '2026-12-18', 'Pakan Komplit Broiler Crumble', 'pakan_jadi', 262.0, 2.0, 260.0, 525.0, 9100, 2366000, 'Akumulasi konsumsi batch sesuai kurva', '20000000-0000-4000-8000-000000000003'),
  ('44000000-0000-4000-8000-000000000004', '30000000-0000-4000-8000-000000000001', '35000000-0000-4000-8000-000000000002', NULL, '33000000-0000-4000-8000-000000000002', '42000000-0000-4000-8000-000000000002', '2026-12-18', 'Pakan Komplit Layer Produksi Mash', 'pakan_jadi', 115.0, 1.8, 113.2, 230.0, 7950, 899940, 'Rata-rata 114,9 g/ekor/hari', '20000000-0000-4000-8000-000000000003'),
  ('44000000-0000-4000-8000-000000000005', '30000000-0000-4000-8000-000000000001', NULL, '36000000-0000-4000-8000-000000000001', '33000000-0000-4000-8000-000000000004', '42000000-0000-4000-8000-000000000006', '2026-12-18', 'Ransum TMR Sapi Perah Laktasi', 'silase', 42.0, 1.5, 40.5, 85.0, 2530, 102465, 'Hijauan silase + konsentrat laktasi', '20000000-0000-4000-8000-000000000003'),
  ('44000000-0000-4000-8000-000000000006', '30000000-0000-4000-8000-000000000001', '35000000-0000-4000-8000-000000000004', NULL, '33000000-0000-4000-8000-000000000006', '42000000-0000-4000-8000-000000000003', '2026-12-18', 'Ransum Babi Grower 30-60 kg', 'konsentrat', 41.0, 1.2, 39.8, 95.0, 6348, 252650, '2,09 kg/ekor/hari untuk 19 ekor babi grower', '20000000-0000-4000-8000-000000000003')
ON CONFLICT (id) DO NOTHING;

-- 18. CATATAN PRODUKSI (TELUR UNGGAS & SUSU RUMINANSIA — SATUAN TERPISAH TEGAS!)
INSERT INTO public.production_records (id, farm_id, production_category, animal_id, group_id, cycle_id, record_date, output_unit, live_hen_population, eggs_total, eggs_normal, eggs_cracked, eggs_abnormal, eggs_culled, eggs_weight_kg, eggs_sold, lactation_period, milk_morning_liters, milk_noon_liters, milk_evening_liters, milk_quality_grade, total_quantity, marketable_quantity, notes, created_by) VALUES
  -- Produksi Telur Layer (Butir)
  ('45000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', 'eggs', NULL, '35000000-0000-4000-8000-000000000002', '34000000-0000-4000-8000-000000000002', '2026-12-15', 'butir', 985, 898, 879, 11, 5, 3, 56.12, 870, NULL, NULL, NULL, NULL, NULL, 898, 879, 'HDP 91,17%', '20000000-0000-4000-8000-000000000003'),
  ('45000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000001', 'eggs', NULL, '35000000-0000-4000-8000-000000000002', '34000000-0000-4000-8000-000000000002', '2026-12-16', 'butir', 985, 904, 886, 10, 5, 3, 56.50, 885, NULL, NULL, NULL, NULL, NULL, 904, 886, 'HDP 91,78%', '20000000-0000-4000-8000-000000000003'),
  ('45000000-0000-4000-8000-000000000003', '30000000-0000-4000-8000-000000000001', 'eggs', NULL, '35000000-0000-4000-8000-000000000002', '34000000-0000-4000-8000-000000000002', '2026-12-17', 'butir', 985, 901, 884, 9, 5, 3, 56.31, 880, NULL, NULL, NULL, NULL, NULL, 901, 884, 'HDP 91,47%', '20000000-0000-4000-8000-000000000003'),
  ('45000000-0000-4000-8000-000000000004', '30000000-0000-4000-8000-000000000001', 'eggs', NULL, '35000000-0000-4000-8000-000000000002', '34000000-0000-4000-8000-000000000002', '2026-12-18', 'butir', 985, 908, 891, 9, 5, 3, 56.75, 890, NULL, NULL, NULL, NULL, NULL, 908, 891, 'HDP 92,18%', '20000000-0000-4000-8000-000000000003'),
  -- Produksi Telur Itik Mojosari (Butir)
  ('45000000-0000-4000-8000-000000000005', '30000000-0000-4000-8000-000000000001', 'eggs', NULL, '35000000-0000-4000-8000-000000000003', '34000000-0000-4000-8000-000000000002', '2026-12-18', 'butir', 296, 234, 229, 3, 1, 1, 16.38, 225, NULL, NULL, NULL, NULL, NULL, 234, 229, 'HDP Itik 79,05%', '20000000-0000-4000-8000-000000000003'),
  -- Produksi Susu Sapi Perah FH Melati & Cempaka + Kambing PE Kemuning (Liter)
  ('45000000-0000-4000-8000-000000000006', '30000000-0000-4000-8000-000000000001', 'milk', '36000000-0000-4000-8000-000000000001', NULL, '34000000-0000-4000-8000-000000000003', '2026-12-17', 'liter', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, 2, 11.40, 0.00, 8.20, 'Grade A (BJ 1,028; Uji Alkohol Negatif)', 19.60, 19.60, 'Pemerahan Melati stabil', '20000000-0000-4000-8000-000000000003'),
  ('45000000-0000-4000-8000-000000000007', '30000000-0000-4000-8000-000000000001', 'milk', '36000000-0000-4000-8000-000000000001', NULL, '34000000-0000-4000-8000-000000000003', '2026-12-18', 'liter', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, 2, 11.60, 0.00, 8.40, 'Grade A (BJ 1,028; Lemak 3,7%)', 20.00, 20.00, 'Produksi puncak 20 liter/hari', '20000000-0000-4000-8000-000000000003'),
  ('45000000-0000-4000-8000-000000000008', '30000000-0000-4000-8000-000000000001', 'milk', '36000000-0000-4000-8000-000000000002', NULL, '34000000-0000-4000-8000-000000000003', '2026-12-18', 'liter', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, 1, 9.50, 0.00, 6.90, 'Grade A (BJ 1,027)', 16.40, 16.40, 'Laktasi ke-1 Cempaka', '20000000-0000-4000-8000-000000000003'),
  ('45000000-0000-4000-8000-000000000009', '30000000-0000-4000-8000-000000000001', 'milk', '36000000-0000-4000-8000-000000000005', NULL, NULL, '2026-12-18', 'liter', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, 2, 1.15, 0.00, 0.75, 'Grade A Susu Kambing PE', 1.90, 1.90, 'Susu kambing PE segar dikemas pasteurisasi', '20000000-0000-4000-8000-000000000003')
ON CONFLICT (id) DO NOTHING;

-- 19. KESEHATAN, PENGOBATAN (MASA HENTI OBAT), DAN VAKSINASI
INSERT INTO public.health_records (id, farm_id, animal_id, group_id, housing_unit_id, checkup_date, record_type, affected_count, symptoms, tentative_diagnosis, diagnosis_status, action_taken, recovery_status, examiner_name, follow_up_date, notes, created_by) VALUES
  ('46000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', NULL, '35000000-0000-4000-8000-000000000001', '33000000-0000-4000-8000-000000000001', '2026-12-09', 'illness', 12, 'Napas ngorok ringan pada sudut timur kandang pasca hujan deras', 'Suspek CRD ringan (evaluasi drh.)', 'confirmed_vet', 'Perbaikan tirai ventilasi + pemberian multivitamin elektrolit air minum', 'recovered', 'drh. Andi Pratama', '2026-12-14', 'Telah pulih tanpa residu antibiotik menjelang panen', '20000000-0000-4000-8000-000000000004'),
  ('46000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000001', '36000000-0000-4000-8000-000000000002', NULL, '33000000-0000-4000-8000-000000000004', '2026-12-12', 'illness', 1, 'Kuartir kiri belakang ambing sedikit hangat, skor CMT +1', 'Mastitis subklinis ringan kuartir kiri belakang', 'confirmed_vet', 'Dipping iodin intensif, pemerahan tuntas terpisah, terapi sesuai resep dokter hewan', 'improving', 'drh. Andi Pratama', '2026-12-20', 'Perhatikan masa henti obat sebelum susu dijual kembali', '20000000-0000-4000-8000-000000000004')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.treatment_records (id, farm_id, health_record_id, animal_id, group_id, inventory_item_id, treatment_date, medicine_name, dosage, administration_route, duration_days, withdrawal_period_days, safe_consumption_date, administered_by, cost, notes) VALUES
  ('46100000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', '46000000-0000-4000-8000-000000000002', '36000000-0000-4000-8000-000000000002', NULL, '40000000-0000-4000-8000-000000000007', '2026-12-12', 'Oxytetracycline LA Injeksi', '1 ml per 10 kg BB sesuai resep drh.', 'Injeksi Intramuskular (IM)', 1, 7, '2026-12-19', 'drh. Andi Pratama', 45000, 'Masa henti susu 7 hari s.d. 19/12/2026')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.vaccination_records (id, farm_id, animal_id, group_id, inventory_item_id, vaccination_date, vaccine_name, disease_target, batch_number, dosage, method, vaccinated_count, administered_by, next_schedule_date, cost, notes) VALUES
  ('46200000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', NULL, '35000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000005', '2026-11-24', 'Medivac ND-IB', 'Newcastle Disease & Infectious Bronchitis', 'MED-2609-A', '1 dosis/ekor', 'Tetes mata', 1992, 'drh. Andi Pratama', '2026-12-12', 190000, 'Vaksinasi pertama hari ke-4'),
  ('46200000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000001', NULL, '35000000-0000-4000-8000-000000000002', '40000000-0000-4000-8000-000000000005', '2026-10-25', 'Medivac ND La Sota Booster', 'Newcastle Disease', 'MED-2608-L', '1 dosis/ekor', 'Air minum', 988, 'drh. Andi Pratama', '2026-12-25', 95000, 'Booster berkala tiap 2 bulan untuk menjaga titer antibodi layer'),
  ('46200000-0000-4000-8000-000000000003', '30000000-0000-4000-8000-000000000001', '36000000-0000-4000-8000-000000000001', NULL, NULL, '2026-08-15', 'Vaksin PMK Aftopor', 'Penyakit Mulut dan Kuku (PMK)', 'PMK-2026-08', '2 ml SC', 'Injeksi Subkutan', 1, 'drh. Andi Pratama', '2027-02-15', 35000, 'Booster 6 bulanan sapi perah')
ON CONFLICT (id) DO NOTHING;

-- 20. REPRODUKSI (RUMINANSIA IB & PKB, BABI FARROWING, KELINCI KINDLING)
INSERT INTO public.reproduction_records (id, farm_id, species_id, female_animal_id, male_animal_id, sire_straw_or_code, estrus_date, mating_date, mating_method, inseminator_name, service_number, expected_birth_date, status, species_specific_data, notes) VALUES
  -- Sapi Bali Srikandi (IB -> Positif Bunting)
  ('47000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000201', '36000000-0000-4000-8000-000000000004', NULL, 'STRAW-BALI-SGSR-209', '2026-07-14', '2026-07-15', 'artificial_insemination', 'drh. Andi Pratama (SIM-IB 7309)', 1, '2027-04-24', 'pregnant', '{"cervical_mucus":"jernih","deposition":"corpus_uteri"}'::jsonb, 'IB dosis tunggal tepat waktu (S/C = 1)'),
  -- Induk Babi Landrace A1 (2 kelahiran berurutan untuk perhitungan interval kelahiran & produktivitas induk)
  ('47000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000301', '36000000-0000-4000-8000-000000000007', '36000000-0000-4000-8000-000000000008', NULL, '2025-11-14', '2025-11-15', 'natural', NULL, 1, '2026-03-09', 'birthed', '{"parity":2,"standing_heat_hours":48}'::jsonb, 'Perkawinan paritas ke-2 berhasil lahir'),
  ('47000000-0000-4000-8000-000000000003', '30000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000301', '36000000-0000-4000-8000-000000000007', '36000000-0000-4000-8000-000000000008', NULL, '2026-05-03', '2026-05-04', 'natural', NULL, 1, '2026-08-26', 'birthed', '{"parity":3,"standing_heat_hours":44}'::jsonb, 'Perkawinan paritas ke-3 menghasilkan sapihan GRP-BB-FIN01'),
  -- Induk Kelinci Doe NZW-01
  ('47000000-0000-4000-8000-000000000004', '30000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000302', '36000000-0000-4000-8000-000000000009', '36000000-0000-4000-8000-000000000010', NULL, '2026-09-05', '2026-09-05', 'natural', NULL, 1, '2026-10-06', 'birthed', '{"nest_box_installed":"2026-10-02"}'::jsonb, 'Kindling sukses 9 ekor'),
  ('47000000-0000-4000-8000-000000000005', '30000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000302', '36000000-0000-4000-8000-000000000009', '36000000-0000-4000-8000-000000000010', NULL, '2026-11-28', '2026-11-28', 'natural', NULL, 1, '2026-12-29', 'pregnant', '{"nest_box_due":"2026-12-25"}'::jsonb, 'Bunting aktif palpasi positif hari ke-14')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.pregnancy_checks (id, farm_id, reproduction_record_id, female_animal_id, check_date, method, result, estimated_gestation_days, examiner_name, notes) VALUES
  ('47100000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', '47000000-0000-4000-8000-000000000001', '36000000-0000-4000-8000-000000000004', '2026-09-20', 'rectal_palpation', 'positive', 67, 'drh. Andi Pratama', 'PKB positif fetus berkembang normal'),
  ('47100000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000001', '47000000-0000-4000-8000-000000000003', '36000000-0000-4000-8000-000000000007', '2026-06-05', 'ultrasound_usg', 'positive', 32, 'drh. Andi Pratama', 'USG abdomen positif vesikel amnion jelas'),
  ('47100000-0000-4000-8000-000000000003', '30000000-0000-4000-8000-000000000001', '47000000-0000-4000-8000-000000000005', '36000000-0000-4000-8000-000000000009', '2026-12-12', 'abdominal_palpation', 'positive', 14, 'Siti Aisyah, S.Pt.', 'Palpasi abdomen lembut teraba embrio sebesar kelereng')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.birth_records (id, farm_id, reproduction_record_id, female_animal_id, male_animal_id, birth_date, total_born, born_alive, stillborn, dam_condition, offspring_condition, avg_birth_weight_kg, target_weaning_date, notes) VALUES
  ('47200000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', '47000000-0000-4000-8000-000000000002', '36000000-0000-4000-8000-000000000007', '36000000-0000-4000-8000-000000000008', '2026-03-10', 11, 10, 1, 'normal', 'Aktif menyusu kolostrum, injeksi Fe hari ke-3', 1.42, '2026-04-14', 'Farrowing paritas 2'),
  ('47200000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000001', '47000000-0000-4000-8000-000000000003', '36000000-0000-4000-8000-000000000007', '36000000-0000-4000-8000-000000000008', '2026-08-27', 12, 11, 1, 'normal', 'Vigorous, lampu pemanas aktif', 1.48, '2026-10-01', 'Farrowing paritas 3 (interval kelahiran 170 hari)'),
  ('47200000-0000-4000-8000-000000000003', '30000000-0000-4000-8000-000000000001', '47000000-0000-4000-8000-000000000004', '36000000-0000-4000-8000-000000000009', '36000000-0000-4000-8000-000000000010', '2026-10-06', 9, 9, 0, 'normal', 'Sarang bulu tebal hangat, 100% lahir hidup', 0.058, '2026-11-10', 'Kindling kelinci NZW-01')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.weaning_records (id, farm_id, birth_record_id, female_animal_id, weaning_date, weaned_count, pre_weaning_mortality, avg_weaning_weight_kg, total_weaning_weight_kg, destination_group_id, notes) VALUES
  ('47300000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', '47200000-0000-4000-8000-000000000001', '36000000-0000-4000-8000-000000000007', '2026-04-14', 10, 0, 8.20, 82.00, NULL, 'Keberhasilan sapih 100%'),
  ('47300000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000001', '47200000-0000-4000-8000-000000000002', '36000000-0000-4000-8000-000000000007', '2026-10-01', 10, 1, 8.55, 85.50, '35000000-0000-4000-8000-000000000004', '10 ekor disapih masuk kelompok penggemukan'),
  ('47300000-0000-4000-8000-000000000003', '30000000-0000-4000-8000-000000000001', '47200000-0000-4000-8000-000000000003', '36000000-0000-4000-8000-000000000009', '2026-11-10', 9, 0, 0.63, 5.67, '35000000-0000-4000-8000-000000000005', '9 ekor anakan kelinci disapih sehat')
ON CONFLICT (id) DO NOTHING;

-- 21. TRANSAKSI KEUANGAN, PENJUALAN & ALOKASI BIAYA HPP (ANTI-DOUBLE-COUNTING)
INSERT INTO public.financial_transactions (id, farm_id, category_id, transaction_code, transaction_date, flow_type, amount, payment_method, counterparty, group_id, animal_id, cycle_id, inventory_transaction_id, description, is_demo, created_by) VALUES
  -- Pembelian DOC langsung untuk Batch Broiler (Direct Seed Cost -> masuk HPP)
  ('48000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', '13000000-0000-4000-8000-000000000101', 'TRX-202611-001', '2026-11-20', 'expense', 17000000.00, 'transfer', 'PT Charoen Bibit Sulawesi', '35000000-0000-4000-8000-000000000001', NULL, '34000000-0000-4000-8000-000000000001', NULL, 'Pembelian 2.000 ekor DOC Broiler Cobb 500 @ Rp 8.500', TRUE, '20000000-0000-4000-8000-000000000002'),
  -- Pembelian Stok Pakan (Arus Kas Keluar ke Persediaan — TIDAK langsung masuk HPP agar tidak hitung ganda!)
  ('48000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000001', '13000000-0000-4000-8000-000000000102', 'TRX-202611-002', '2026-11-19', 'expense', 59150000.00, 'transfer', 'PT Japfa Pakan Makassar', NULL, NULL, NULL, '41000000-0000-4000-8000-000000000001', 'Pembelian stok persediaan pakan broiler 6.500 kg', TRUE, '20000000-0000-4000-8000-000000000002'),
  ('48000000-0000-4000-8000-000000000003', '30000000-0000-4000-8000-000000000001', '13000000-0000-4000-8000-000000000102', 'TRX-202612-001', '2026-12-01', 'expense', 39750000.00, 'transfer', 'PT Japfa Pakan Makassar', NULL, NULL, NULL, '41000000-0000-4000-8000-000000000003', 'Pembelian stok persediaan pakan layer 5.000 kg', TRUE, '20000000-0000-4000-8000-000000000002'),
  -- Biaya Overhead Operasional (Listrik & Tenaga Kerja)
  ('48000000-0000-4000-8000-000000000004', '30000000-0000-4000-8000-000000000001', '13000000-0000-4000-8000-000000000105', 'TRX-202612-002', '2026-12-05', 'expense', 9500000.00, 'transfer', 'Tim Operator Kandang (4 Orang)', NULL, NULL, NULL, NULL, 'Gaji tenaga kerja kandang bulan Desember 2026', TRUE, '20000000-0000-4000-8000-000000000001'),
  ('48000000-0000-4000-8000-000000000005', '30000000-0000-4000-8000-000000000001', '13000000-0000-4000-8000-000000000106', 'TRX-202612-003', '2026-12-10', 'expense', 3450000.00, 'transfer', 'PLN Wilayah Sulselrabar', NULL, NULL, NULL, NULL, 'Tagihan listrik blower closed house & mesin perah Des 2026', TRUE, '20000000-0000-4000-8000-000000000002'),
  -- Pendapatan Penjualan Telur & Susu & Ternak
  ('48000000-0000-4000-8000-000000000006', '30000000-0000-4000-8000-000000000001', '13000000-0000-4000-8000-000000000002', 'TRX-202612-004', '2026-12-15', 'income', 31800000.00, 'transfer', 'Grosir Telur Daya Makassar', '35000000-0000-4000-8000-000000000002', NULL, '34000000-0000-4000-8000-000000000002', NULL, 'Penjualan 15.900 butir telur ayam segar @ Rp 2.000 (1-18 Des)', TRUE, '20000000-0000-4000-8000-000000000002'),
  ('48000000-0000-4000-8000-000000000007', '30000000-0000-4000-8000-000000000001', '13000000-0000-4000-8000-000000000003', 'TRX-202612-005', '2026-12-17', 'income', 9828000.00, 'transfer', 'Kafe & Pasteurisasi Susu Panakkukang', NULL, NULL, '34000000-0000-4000-8000-000000000003', NULL, 'Penjualan 655,2 liter susu sapi segar Grade A @ Rp 15.000', TRUE, '20000000-0000-4000-8000-000000000002'),
  ('48000000-0000-4000-8000-000000000008', '30000000-0000-4000-8000-000000000001', '13000000-0000-4000-8000-000000000001', 'TRX-202612-006', '2026-12-14', 'income', 28500000.00, 'transfer', 'RPH Tamangapa', NULL, NULL, NULL, NULL, 'Penjualan 1 ekor sapi potong siap potong (siklus sebelumnya)', TRUE, '20000000-0000-4000-8000-000000000001')
ON CONFLICT (farm_id, transaction_code) DO NOTHING;

INSERT INTO public.production_cost_allocations (id, farm_id, allocation_date, source_type, financial_transaction_id, inventory_transaction_id, cost_behavior, cost_traceability, target_output_type, group_id, cycle_id, allocated_amount, notes) VALUES
  -- Alokasi Biaya Produksi Batch Broiler (Output: kg bobot hidup)
  ('48100000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', '2026-11-20', 'seed_acquisition', '48000000-0000-4000-8000-000000000001', NULL, 'variable', 'direct', 'live_weight_kg', '35000000-0000-4000-8000-000000000001', '34000000-0000-4000-8000-000000000001', 17000000.00, 'Biaya DOC 2.000 ekor'),
  ('48100000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000001', '2026-12-18', 'inventory_usage', NULL, '41000000-0000-4000-8000-000000000002', 'variable', 'direct', 'live_weight_kg', '35000000-0000-4000-8000-000000000001', '34000000-0000-4000-8000-000000000001', 40495000.00, 'Pemakaian pakan 4.450 kg @ WAC Rp 9.100'),
  ('48100000-0000-4000-8000-000000000003', '30000000-0000-4000-8000-000000000001', '2026-11-24', 'inventory_usage', NULL, '41000000-0000-4000-8000-000000000006', 'variable', 'direct', 'live_weight_kg', '35000000-0000-4000-8000-000000000001', '34000000-0000-4000-8000-000000000001', 190000.00, 'Pemakaian vaksin ND-IB 2 vial'),
  ('48100000-0000-4000-8000-000000000004', '30000000-0000-4000-8000-000000000001', '2026-12-10', 'overhead_allocation', '48000000-0000-4000-8000-000000000005', NULL, 'variable', 'indirect', 'live_weight_kg', '35000000-0000-4000-8000-000000000001', '34000000-0000-4000-8000-000000000001', 1850000.00, 'Alokasi listrik closed house (53,6%)'),
  ('48100000-0000-4000-8000-000000000005', '30000000-0000-4000-8000-000000000001', '2026-12-05', 'overhead_allocation', '48000000-0000-4000-8000-000000000004', NULL, 'fixed', 'indirect', 'live_weight_kg', '35000000-0000-4000-8000-000000000001', '34000000-0000-4000-8000-000000000001', 2500000.00, 'Alokasi tenaga kerja kandang broiler'),
  -- Alokasi Biaya Produksi Layer 1-18 Des 2026 (Output: butir telur layak jual)
  ('48100000-0000-4000-8000-000000000006', '30000000-0000-4000-8000-000000000001', '2026-12-18', 'inventory_usage', NULL, '41000000-0000-4000-8000-000000000004', 'variable', 'direct', 'eggs_butir', '35000000-0000-4000-8000-000000000002', '34000000-0000-4000-8000-000000000002', 22800000.00, 'Pemakaian pakan layer 1-18 Des'),
  ('48100000-0000-4000-8000-000000000007', '30000000-0000-4000-8000-000000000001', '2026-12-05', 'overhead_allocation', '48000000-0000-4000-8000-000000000004', NULL, 'fixed', 'indirect', 'eggs_butir', '35000000-0000-4000-8000-000000000002', '34000000-0000-4000-8000-000000000002', 2400000.00, 'Alokasi tenaga kerja & penyusutan pullet bulanan')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.sales_records (id, farm_id, financial_transaction_id, sale_date, product_type, group_id, buyer_name, quantity, unit, unit_price, total_price, notes) VALUES
  ('48200000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', '48000000-0000-4000-8000-000000000006', '2026-12-15', 'eggs', '35000000-0000-4000-8000-000000000002', 'Grosir Telur Daya Makassar', 15900, 'butir', 2000, 31800000, 'Telur normal grade A'),
  ('48200000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000001', '48000000-0000-4000-8000-000000000007', '2026-12-17', 'milk', NULL, 'Kafe & Pasteurisasi Susu Panakkukang', 655.2, 'liter', 15000, 9828000, 'Susu sapi segar dingin 4°C')
ON CONFLICT (id) DO NOTHING;

-- 22. JADWAL KEGIATAN, PENGINGAT & NOTIFIKASI
INSERT INTO public.tasks (id, farm_id, task_category, title, description, due_date, priority, status, animal_id, group_id) VALUES
  ('49000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', 'health_checkup', 'Pemeriksaan Ulang Mastitis Sapi Cempaka (SP-FH-002)', 'Uji CMT ulang pasca selesai masa henti obat 19/12/2026', '2026-12-20', 'urgent', 'pending', '36000000-0000-4000-8000-000000000002', NULL),
  ('49000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000001', 'vaccination', 'Booster Vaksin ND La Sota Flock Layer', 'Vaksinasi via air minum pagi hari (puasa minum 2 jam sebelumnya)', '2026-12-25', 'high', 'pending', NULL, '35000000-0000-4000-8000-000000000002'),
  ('49000000-0000-4000-8000-000000000003', '30000000-0000-4000-8000-000000000001', 'reproduction', 'Pasang Kotak Sarang (Nest Box) Induk Kelinci Doe NZW-01', 'H-4 menjelang perkiraan kelahiran tanggal 29/12/2026', '2026-12-25', 'high', 'pending', '36000000-0000-4000-8000-000000000009', NULL),
  ('49000000-0000-4000-8000-000000000004', '30000000-0000-4000-8000-000000000001', 'harvest', 'Persiapan Panen Utama Batch Broiler BATCH-BR-2611', 'Sampling bobot akhir & koordinasi tim tangkap malam', '2026-12-25', 'high', 'pending', NULL, '35000000-0000-4000-8000-000000000001'),
  ('49000000-0000-4000-8000-000000000005', '30000000-0000-4000-8000-000000000001', 'weighing', 'Penimbangan Rutin Bulanan Sapi & Kambing', 'Evaluasi ADG dan BCS seluruh ternak ruminansia', '2027-01-02', 'medium', 'pending', NULL, NULL),
  ('49000000-0000-4000-8000-000000000006', '30000000-0000-4000-8000-000000000001', 'inventory', 'Restock Vaksin Medivac ND-IB (Stok di bawah batas minimum)', 'Sisa stok 3 vial dari batas minimum 5 vial', '2026-12-21', 'urgent', 'pending', NULL, NULL)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.notifications (id, farm_id, severity, category, title, message, action_url, is_read) VALUES
  ('49100000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', 'warning', 'inventory', 'Stok Vaksin ND-IB Menipis', 'Sisa stok Vaksin Medivac ND-IB tinggal 3 vial (batas minimum: 5 vial).', '/inventory', FALSE),
  ('49100000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000001', 'danger', 'health', 'Masa Henti Obat Aktif: Sapi Cempaka (SP-FH-002)', 'Susu dari SP-FH-002 belum boleh dijual hingga 19/12/2026 (terapi Oxytetracycline LA).', '/health', FALSE),
  ('49100000-0000-4000-8000-000000000003', '30000000-0000-4000-8000-000000000001', 'info', 'reproduction', 'Persiapan Kelahiran Kelinci Doe NZW-01', 'Perkiraan kelahiran tanggal 29/12/2026. Siapkan kotak sarang pada 25/12/2026.', '/reproduction', FALSE)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.audit_logs (id, farm_id, actor_user_id, actor_name, entity_type, entity_id, action, after_data, metadata) VALUES
  ('49200000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001', 'Dr. Ir. Budi Santoso', 'farms', '30000000-0000-4000-8000-000000000001', 'create', '{"code":"FT-MAROS-01","is_demo":true}'::jsonb, '{"source":"seed_demo"}'::jsonb),
  ('49200000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000004', 'drh. Andi Pratama', 'treatment_records', '46100000-0000-4000-8000-000000000001', 'create', '{"animal":"SP-FH-002","withdrawal_period_days":7}'::jsonb, '{"source":"vet_visit"}'::jsonb)
ON CONFLICT (id) DO NOTHING;
