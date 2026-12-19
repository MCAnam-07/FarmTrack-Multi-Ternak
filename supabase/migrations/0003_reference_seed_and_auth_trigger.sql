-- ============================================================================
-- FarmTrack Multi-Ternak — Migration 0003: Master Reference Data & Auth Trigger
-- Memastikan database Supabase Cloud yang hanya menjalankan folder migrations/
-- (tanpa seed.sql demo) tetap memiliki 6 peran, 13 spesies, 19 ras, tipe produksi,
-- 15 kategori keuangan standar, serta trigger otomatis pembuatan profil & peternakan
-- saat pendaftaran pengguna baru (termasuk ketika Email Confirmation aktif).
-- ============================================================================

-- 1. ROLES (6 Peran RBAC Wajib)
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
  ('10000000-0000-4000-8000-000000000101', 'ayam_broiler', 'Ayam Broiler', 'Gallus gallus domesticus', 'avian', 'group', FALSE, FALSE, FALSE, NULL),
  ('10000000-0000-4000-8000-000000000102', 'ayam_petelur', 'Ayam Petelur', 'Gallus gallus domesticus', 'avian', 'group', TRUE, FALSE, FALSE, NULL),
  ('10000000-0000-4000-8000-000000000103', 'ayam_kampung', 'Ayam Kampung', 'Gallus gallus domesticus', 'avian', 'group', TRUE, FALSE, FALSE, NULL),
  ('10000000-0000-4000-8000-000000000104', 'itik', 'Itik', 'Anas platyrhynchos domesticus', 'avian', 'group', TRUE, FALSE, FALSE, NULL),
  ('10000000-0000-4000-8000-000000000105', 'bebek', 'Bebek Pedaging', 'Anas platyrhynchos / Cairina moschata', 'avian', 'group', TRUE, FALSE, FALSE, NULL),
  ('10000000-0000-4000-8000-000000000106', 'puyuh', 'Puyuh', 'Coturnix coturnix japonica', 'avian', 'group', TRUE, FALSE, FALSE, NULL),
  ('10000000-0000-4000-8000-000000000201', 'sapi_potong', 'Sapi Potong', 'Bos taurus / Bos javanicus', 'ruminant', 'individual', FALSE, FALSE, TRUE, 283),
  ('10000000-0000-4000-8000-000000000202', 'sapi_perah', 'Sapi Perah', 'Bos taurus', 'ruminant', 'individual', FALSE, TRUE, TRUE, 280),
  ('10000000-0000-4000-8000-000000000203', 'kambing', 'Kambing', 'Capra aegagrus hircus', 'ruminant', 'individual', FALSE, TRUE, TRUE, 150),
  ('10000000-0000-4000-8000-000000000204', 'domba', 'Domba', 'Ovis aries', 'ruminant', 'individual', FALSE, FALSE, TRUE, 148),
  ('10000000-0000-4000-8000-000000000205', 'kerbau', 'Kerbau', 'Bubalus bubalis', 'ruminant', 'individual', FALSE, TRUE, TRUE, 310),
  ('10000000-0000-4000-8000-000000000301', 'babi', 'Babi', 'Sus scrofa domesticus', 'monogastric', 'hybrid', FALSE, FALSE, TRUE, 114),
  ('10000000-0000-4000-8000-000000000302', 'kelinci', 'Kelinci', 'Oryctolagus cuniculus', 'monogastric', 'hybrid', FALSE, FALSE, TRUE, 31)
ON CONFLICT (code) DO NOTHING;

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
  ('13000000-0000-4000-8000-000000000001', NULL, 'inc_livestock_sale', 'Penjualan Ternak Hidup', 'income', NULL, NULL, FALSE),
  ('13000000-0000-4000-8000-000000000002', NULL, 'inc_egg_sale', 'Penjualan Telur', 'income', NULL, NULL, FALSE),
  ('13000000-0000-4000-8000-000000000003', NULL, 'inc_milk_sale', 'Penjualan Susu Segar', 'income', NULL, NULL, FALSE),
  ('13000000-0000-4000-8000-000000000004', NULL, 'inc_byproduct', 'Penjualan Pupuk Kompos & Hasil Samping', 'income', NULL, NULL, FALSE),
  ('13000000-0000-4000-8000-000000000005', NULL, 'inc_other', 'Pendapatan Tambahan Lainnya', 'income', NULL, NULL, FALSE),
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

-- 6. RPC & TRIGGER AUTO-PROVISIONING PENGGUNA BARU SUPABASE AUTH
CREATE OR REPLACE FUNCTION public.ensure_my_default_farm(
  p_farm_name TEXT DEFAULT NULL,
  p_province TEXT DEFAULT 'Sulawesi Selatan',
  p_regency_city TEXT DEFAULT 'Makassar'
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_email TEXT;
  v_full_name TEXT;
  v_existing_farm_id UUID;
  v_new_farm_id UUID;
  v_farm_code TEXT;
  v_farm_title TEXT;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Tidak terautentikasi.';
  END IF;

  SELECT email, COALESCE(raw_user_meta_data->>'full_name', split_part(email, '@', 1), 'Pengguna FarmTrack')
    INTO v_email, v_full_name
  FROM auth.users
  WHERE id = v_uid;

  INSERT INTO public.profiles (id, email, full_name)
  VALUES (v_uid, COALESCE(v_email, v_uid::text || '@farmtrack.local'), COALESCE(v_full_name, 'Pengguna FarmTrack'))
  ON CONFLICT (id) DO NOTHING;

  SELECT fm.farm_id INTO v_existing_farm_id
  FROM public.farm_members fm
  WHERE fm.user_id = v_uid AND fm.is_active = TRUE
  LIMIT 1;

  IF v_existing_farm_id IS NOT NULL THEN
    RETURN v_existing_farm_id;
  END IF;

  -- Jika peternakan milik user sudah ada tetapi belum tertaut di farm_members
  SELECT f.id INTO v_existing_farm_id
  FROM public.farms f
  WHERE f.owner_user_id = v_uid
  LIMIT 1;

  IF v_existing_farm_id IS NOT NULL THEN
    INSERT INTO public.farm_members (farm_id, user_id, role_code, is_active)
    VALUES (v_existing_farm_id, v_uid, 'owner', TRUE)
    ON CONFLICT (farm_id, user_id) DO UPDATE SET is_active = TRUE;
    UPDATE public.profiles SET default_farm_id = v_existing_farm_id WHERE id = v_uid AND default_farm_id IS NULL;
    RETURN v_existing_farm_id;
  END IF;

  v_farm_code := 'FT-' || UPPER(SUBSTRING(REPLACE(gen_random_uuid()::text, '-', '') FROM 1 FOR 6));
  v_farm_title := COALESCE(NULLIF(TRIM(p_farm_name), ''), 'Unit Peternakan ' || COALESCE(v_full_name, 'Utama'));

  INSERT INTO public.farms (
    code, name, owner_name, owner_user_id, address, province, regency_city, district, village, is_demo, created_by
  )
  VALUES (
    v_farm_code,
    v_farm_title,
    COALESCE(v_full_name, 'Pemilik'),
    v_uid,
    COALESCE(p_regency_city, 'Makassar') || ', ' || COALESCE(p_province, 'Sulawesi Selatan'),
    COALESCE(p_province, 'Sulawesi Selatan'),
    COALESCE(p_regency_city, 'Makassar'),
    'Kecamatan Utama',
    'Desa Utama',
    FALSE,
    v_uid
  )
  RETURNING id INTO v_new_farm_id;

  INSERT INTO public.farm_members (farm_id, user_id, role_code, is_active)
  VALUES (v_new_farm_id, v_uid, 'owner', TRUE)
  ON CONFLICT (farm_id, user_id) DO NOTHING;

  UPDATE public.profiles SET default_farm_id = v_new_farm_id WHERE id = v_uid;

  RETURN v_new_farm_id;
END;
$$;

GRANT EXECUTE ON FUNCTION public.ensure_my_default_farm(TEXT, TEXT, TEXT) TO authenticated;

CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_full_name TEXT;
  v_farm_name TEXT;
  v_province TEXT;
  v_regency TEXT;
  v_new_farm_id UUID;
  v_farm_code TEXT;
BEGIN
  -- Jangan jalankan auto-farm untuk akun demo seed yang memiliki penanda is_demo = true
  IF COALESCE((NEW.raw_user_meta_data->>'is_demo')::boolean, FALSE) THEN
    RETURN NEW;
  END IF;

  v_full_name := COALESCE(NULLIF(TRIM(NEW.raw_user_meta_data->>'full_name'), ''), split_part(NEW.email, '@', 1), 'Pengguna');
  v_farm_name := NULLIF(TRIM(NEW.raw_user_meta_data->>'farm_name'), '');
  v_province := COALESCE(NULLIF(TRIM(NEW.raw_user_meta_data->>'province'), ''), 'Sulawesi Selatan');
  v_regency := COALESCE(NULLIF(TRIM(NEW.raw_user_meta_data->>'regency_city'), ''), 'Makassar');

  INSERT INTO public.profiles (id, email, full_name)
  VALUES (NEW.id, NEW.email, v_full_name)
  ON CONFLICT (id) DO NOTHING;

  IF v_farm_name IS NOT NULL THEN
    v_farm_code := 'FT-' || UPPER(SUBSTRING(REPLACE(gen_random_uuid()::text, '-', '') FROM 1 FOR 6));
    INSERT INTO public.farms (
      code, name, owner_name, owner_user_id, address, province, regency_city, district, village, is_demo, created_by
    )
    VALUES (
      v_farm_code,
      v_farm_name,
      v_full_name,
      NEW.id,
      v_regency || ', ' || v_province,
      v_province,
      v_regency,
      'Kecamatan Utama',
      'Desa Utama',
      FALSE,
      NEW.id
    )
    RETURNING id INTO v_new_farm_id;

    INSERT INTO public.farm_members (farm_id, user_id, role_code, is_active)
    VALUES (v_new_farm_id, NEW.id, 'owner', TRUE)
    ON CONFLICT (farm_id, user_id) DO NOTHING;

    UPDATE public.profiles SET default_farm_id = v_new_farm_id WHERE id = NEW.id;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_on_auth_user_created ON auth.users;
CREATE TRIGGER trg_on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_auth_user();
