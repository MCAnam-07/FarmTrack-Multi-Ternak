-- ============================================================================
-- FarmTrack Multi-Ternak — Migration 0001: Normalized Database Schema (40 Tables)
-- Compatible with Supabase PostgreSQL & Standalone PostgreSQL / PGlite
-- All timestamps stored in UTC (TIMESTAMPTZ)
-- ============================================================================

DO $$
BEGIN
  CREATE EXTENSION IF NOT EXISTS "pgcrypto";
EXCEPTION WHEN OTHERS THEN
  -- PostgreSQL 13+ provides built-in gen_random_uuid() natively
  NULL;
END $$;

-- Bootstrap minimal auth schema & auth.uid() when running outside Supabase Cloud (e.g. PGlite / CI Postgres)
CREATE SCHEMA IF NOT EXISTS auth;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'auth' AND table_name = 'users'
  ) THEN
    CREATE TABLE auth.users (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      email TEXT UNIQUE NOT NULL,
      encrypted_password TEXT,
      raw_user_meta_data JSONB NOT NULL DEFAULT '{}'::jsonb,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  END IF;
END $$;

CREATE OR REPLACE FUNCTION auth.uid()
RETURNS UUID
LANGUAGE sql
STABLE
AS $$
  SELECT COALESCE(
    NULLIF(current_setting('request.jwt.claim.sub', true), '')::uuid,
    (NULLIF(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')::uuid
  );
$$;

-- Trigger helper for updated_at and optimistic concurrency version bump
CREATE OR REPLACE FUNCTION public.touch_updated_at_and_version()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at := NOW();
  NEW.version := COALESCE(OLD.version, 1) + 1;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.touch_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at := NOW();
  RETURN NEW;
END;
$$;

-- ============================================================================
-- 1. USER DAN ORGANISASI (5 TABEL)
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.roles (
  code TEXT PRIMARY KEY CHECK (code IN ('owner', 'administrator', 'manager', 'operator', 'technical_staff', 'viewer')),
  name TEXT NOT NULL,
  description TEXT NOT NULL,
  permissions JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL,
  phone TEXT,
  avatar_url TEXT,
  preferred_timezone TEXT NOT NULL DEFAULT 'Asia/Makassar',
  preferred_language TEXT NOT NULL DEFAULT 'id',
  default_farm_id UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.farms (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  owner_name TEXT NOT NULL,
  owner_user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  address TEXT NOT NULL,
  province TEXT NOT NULL,
  regency_city TEXT NOT NULL,
  district TEXT NOT NULL,
  village TEXT NOT NULL,
  contact_phone TEXT,
  area_sqm NUMERIC(12,2) CHECK (area_sqm IS NULL OR area_sqm >= 0),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  is_demo BOOLEAN NOT NULL DEFAULT FALSE,
  settings JSONB NOT NULL DEFAULT '{}'::jsonb,
  version INTEGER NOT NULL DEFAULT 1,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.profiles
  DROP CONSTRAINT IF EXISTS profiles_default_farm_id_fkey;
ALTER TABLE public.profiles
  ADD CONSTRAINT profiles_default_farm_id_fkey
  FOREIGN KEY (default_farm_id) REFERENCES public.farms(id) ON DELETE SET NULL;

CREATE TABLE IF NOT EXISTS public.farm_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  farm_id UUID NOT NULL REFERENCES public.farms(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  role_code TEXT NOT NULL REFERENCES public.roles(code) ON UPDATE CASCADE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  invited_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (farm_id, user_id)
);

CREATE TABLE IF NOT EXISTS public.farm_invitations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  farm_id UUID NOT NULL REFERENCES public.farms(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  role_code TEXT NOT NULL REFERENCES public.roles(code) ON UPDATE CASCADE,
  token TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'expired', 'revoked')),
  expires_at TIMESTAMPTZ NOT NULL,
  invited_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- 2. MASTER PETERNAKAN (5 TABEL)
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.farm_locations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  farm_id UUID NOT NULL REFERENCES public.farms(id) ON DELETE CASCADE,
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  location_type TEXT NOT NULL CHECK (location_type IN ('housing_zone', 'quarantine_area', 'feed_storage', 'medicine_storage', 'production_unit', 'general')),
  description TEXT,
  area_sqm NUMERIC(12,2) CHECK (area_sqm IS NULL OR area_sqm >= 0),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  version INTEGER NOT NULL DEFAULT 1,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (farm_id, code)
);

CREATE TABLE IF NOT EXISTS public.housing_units (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  farm_id UUID NOT NULL REFERENCES public.farms(id) ON DELETE CASCADE,
  location_id UUID REFERENCES public.farm_locations(id) ON DELETE SET NULL,
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  housing_type TEXT NOT NULL CHECK (housing_type IN ('open_house', 'closed_house', 'battery_cage', 'postal_litter', 'individual_stall', 'colony_pen', 'paddock', 'quarantine', 'maternity_pen', 'hutch', 'other')),
  capacity INTEGER NOT NULL CHECK (capacity > 0),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'maintenance', 'quarantine', 'resting', 'inactive')),
  allowed_livestock_groups TEXT[] NOT NULL DEFAULT ARRAY['avian','ruminant','monogastric'],
  allowed_species_codes TEXT[],
  photo_url TEXT,
  notes TEXT,
  is_demo BOOLEAN NOT NULL DEFAULT FALSE,
  version INTEGER NOT NULL DEFAULT 1,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (farm_id, code)
);

CREATE TABLE IF NOT EXISTS public.species (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  scientific_name TEXT,
  livestock_group TEXT NOT NULL CHECK (livestock_group IN ('avian', 'ruminant', 'monogastric')),
  primary_tracking_mode TEXT NOT NULL CHECK (primary_tracking_mode IN ('group', 'individual', 'hybrid')),
  supports_egg_production BOOLEAN NOT NULL DEFAULT FALSE,
  supports_milk_production BOOLEAN NOT NULL DEFAULT FALSE,
  supports_individual_reproduction BOOLEAN NOT NULL DEFAULT FALSE,
  default_gestation_days INTEGER CHECK (default_gestation_days IS NULL OR default_gestation_days > 0),
  is_demo BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.breeds (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  species_id UUID NOT NULL REFERENCES public.species(id) ON DELETE CASCADE,
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  origin TEXT,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (species_id, code)
);

CREATE TABLE IF NOT EXISTS public.production_types (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  livestock_group TEXT CHECK (livestock_group IN ('avian', 'ruminant', 'monogastric')),
  primary_output_unit TEXT NOT NULL CHECK (primary_output_unit IN ('kg', 'butir', 'liter', 'ekor')),
  description TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- 3. DATA TERNAK (4 TABEL)
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.production_cycles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  farm_id UUID NOT NULL REFERENCES public.farms(id) ON DELETE CASCADE,
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  livestock_group TEXT NOT NULL CHECK (livestock_group IN ('avian', 'ruminant', 'monogastric')),
  production_type_id UUID REFERENCES public.production_types(id) ON DELETE SET NULL,
  start_date DATE NOT NULL,
  end_date DATE,
  target_harvest_date DATE,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('planned', 'active', 'completed', 'cancelled')),
  notes TEXT,
  is_demo BOOLEAN NOT NULL DEFAULT FALSE,
  version INTEGER NOT NULL DEFAULT 1,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (farm_id, code)
);

CREATE TABLE IF NOT EXISTS public.animal_groups (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  farm_id UUID NOT NULL REFERENCES public.farms(id) ON DELETE CASCADE,
  species_id UUID NOT NULL REFERENCES public.species(id) ON DELETE RESTRICT,
  breed_id UUID REFERENCES public.breeds(id) ON DELETE SET NULL,
  production_type_id UUID REFERENCES public.production_types(id) ON DELETE SET NULL,
  cycle_id UUID REFERENCES public.production_cycles(id) ON DELETE SET NULL,
  housing_unit_id UUID REFERENCES public.housing_units(id) ON DELETE SET NULL,
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  group_classification TEXT NOT NULL DEFAULT 'batch' CHECK (group_classification IN ('batch', 'indukan', 'pejantan', 'pembibitan', 'anakan', 'pembesaran', 'penggemukan', 'siap_jual', 'afkir', 'laktasi', 'kering_kandang')),
  origin_source TEXT,
  supplier_name TEXT,
  entry_date DATE NOT NULL,
  initial_age_days INTEGER NOT NULL DEFAULT 0 CHECK (initial_age_days >= 0),
  initial_population INTEGER NOT NULL CHECK (initial_population >= 0),
  current_population INTEGER NOT NULL CHECK (current_population >= 0),
  initial_avg_weight_kg NUMERIC(10,4) CHECK (initial_avg_weight_kg IS NULL OR initial_avg_weight_kg >= 0),
  seed_unit_price NUMERIC(14,2) CHECK (seed_unit_price IS NULL OR seed_unit_price >= 0),
  target_harvest_date DATE,
  target_harvest_weight_kg NUMERIC(10,3) CHECK (target_harvest_weight_kg IS NULL OR target_harvest_weight_kg > 0),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'harvested', 'closed', 'quarantine')),
  notes TEXT,
  is_demo BOOLEAN NOT NULL DEFAULT FALSE,
  version INTEGER NOT NULL DEFAULT 1,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (farm_id, code)
);

CREATE TABLE IF NOT EXISTS public.animals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  farm_id UUID NOT NULL REFERENCES public.farms(id) ON DELETE CASCADE,
  species_id UUID NOT NULL REFERENCES public.species(id) ON DELETE RESTRICT,
  breed_id UUID REFERENCES public.breeds(id) ON DELETE SET NULL,
  group_id UUID REFERENCES public.animal_groups(id) ON DELETE SET NULL,
  cycle_id UUID REFERENCES public.production_cycles(id) ON DELETE SET NULL,
  housing_unit_id UUID REFERENCES public.housing_units(id) ON DELETE SET NULL,
  animal_code TEXT NOT NULL,
  ear_tag TEXT,
  name TEXT,
  sex TEXT NOT NULL CHECK (sex IN ('male', 'female')),
  birth_date DATE,
  entry_date DATE NOT NULL,
  origin_type TEXT NOT NULL DEFAULT 'purchase' CHECK (origin_type IN ('birth', 'purchase', 'grant', 'transfer')),
  origin_source TEXT,
  initial_weight_kg NUMERIC(10,3) CHECK (initial_weight_kg IS NULL OR initial_weight_kg >= 0),
  current_weight_kg NUMERIC(10,3) CHECK (current_weight_kg IS NULL OR current_weight_kg >= 0),
  color_markings TEXT,
  photo_url TEXT,
  dam_id UUID REFERENCES public.animals(id) ON DELETE SET NULL,
  dam_code TEXT,
  sire_id UUID REFERENCES public.animals(id) ON DELETE SET NULL,
  sire_code TEXT,
  production_stage TEXT NOT NULL DEFAULT 'pembesaran' CHECK (production_stage IN ('pedet', 'anakan', 'pembesaran', 'penggemukan', 'dara', 'indukan', 'laktasi', 'kering', 'pejantan', 'pembibitan', 'siap_jual', 'afkir')),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'sold', 'deceased', 'culled', 'transferred_out', 'quarantine')),
  purchase_price NUMERIC(14,2) CHECK (purchase_price IS NULL OR purchase_price >= 0),
  notes TEXT,
  is_demo BOOLEAN NOT NULL DEFAULT FALSE,
  version INTEGER NOT NULL DEFAULT 1,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (farm_id, animal_code)
);

CREATE TABLE IF NOT EXISTS public.animal_movements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  farm_id UUID NOT NULL REFERENCES public.farms(id) ON DELETE CASCADE,
  animal_id UUID REFERENCES public.animals(id) ON DELETE CASCADE,
  group_id UUID REFERENCES public.animal_groups(id) ON DELETE CASCADE,
  from_housing_unit_id UUID REFERENCES public.housing_units(id) ON DELETE SET NULL,
  to_housing_unit_id UUID NOT NULL REFERENCES public.housing_units(id) ON DELETE RESTRICT,
  movement_date DATE NOT NULL,
  quantity INTEGER NOT NULL DEFAULT 1 CHECK (quantity > 0),
  reason TEXT,
  recorded_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT animal_movements_target_xor CHECK (
    (animal_id IS NOT NULL AND group_id IS NULL AND quantity = 1) OR
    (animal_id IS NULL AND group_id IS NOT NULL)
  )
);

-- ============================================================================
-- 4. PERSEDIAAN (4 TABEL — DIDEFINISIKAN SEBELUM PAKAN/KESEHATAN UNTUK FK)
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.suppliers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  farm_id UUID NOT NULL REFERENCES public.farms(id) ON DELETE CASCADE,
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('feed', 'medicine', 'livestock_seed', 'equipment', 'general')),
  contact_person TEXT,
  phone TEXT,
  address TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (farm_id, code)
);

CREATE TABLE IF NOT EXISTS public.inventory_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  farm_id UUID NOT NULL REFERENCES public.farms(id) ON DELETE CASCADE,
  location_id UUID REFERENCES public.farm_locations(id) ON DELETE SET NULL,
  default_supplier_id UUID REFERENCES public.suppliers(id) ON DELETE SET NULL,
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  item_category TEXT NOT NULL CHECK (item_category IN ('raw_feed', 'finished_feed', 'medicine', 'vaccine', 'vitamin', 'equipment', 'barn_supplies')),
  unit TEXT NOT NULL,
  min_stock NUMERIC(12,3) NOT NULL DEFAULT 0 CHECK (min_stock >= 0),
  current_stock NUMERIC(12,3) NOT NULL DEFAULT 0 CHECK (current_stock >= 0),
  weighted_avg_cost NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (weighted_avg_cost >= 0),
  nearest_expiry_date DATE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  is_demo BOOLEAN NOT NULL DEFAULT FALSE,
  version INTEGER NOT NULL DEFAULT 1,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (farm_id, code)
);

CREATE TABLE IF NOT EXISTS public.inventory_lots (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  farm_id UUID NOT NULL REFERENCES public.farms(id) ON DELETE CASCADE,
  inventory_item_id UUID NOT NULL REFERENCES public.inventory_items(id) ON DELETE CASCADE,
  supplier_id UUID REFERENCES public.suppliers(id) ON DELETE SET NULL,
  lot_code TEXT NOT NULL,
  received_date DATE NOT NULL,
  expiry_date DATE,
  initial_quantity NUMERIC(12,3) NOT NULL CHECK (initial_quantity >= 0),
  remaining_quantity NUMERIC(12,3) NOT NULL CHECK (remaining_quantity >= 0),
  unit_cost NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (unit_cost >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (farm_id, inventory_item_id, lot_code)
);

CREATE TABLE IF NOT EXISTS public.inventory_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  farm_id UUID NOT NULL REFERENCES public.farms(id) ON DELETE CASCADE,
  inventory_item_id UUID NOT NULL REFERENCES public.inventory_items(id) ON DELETE CASCADE,
  lot_id UUID REFERENCES public.inventory_lots(id) ON DELETE SET NULL,
  supplier_id UUID REFERENCES public.suppliers(id) ON DELETE SET NULL,
  transaction_date DATE NOT NULL,
  transaction_type TEXT NOT NULL CHECK (transaction_type IN ('initial_stock', 'in_purchase', 'out_usage', 'out_other', 'transfer_mutation', 'adjustment_plus', 'adjustment_minus')),
  quantity NUMERIC(12,3) NOT NULL CHECK (quantity > 0),
  signed_quantity NUMERIC(12,3) NOT NULL,
  unit_cost NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (unit_cost >= 0),
  total_cost NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (total_cost >= 0),
  balance_after NUMERIC(12,3) NOT NULL CHECK (balance_after >= 0),
  wac_after NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (wac_after >= 0),
  reference_entity_type TEXT,
  reference_entity_id UUID,
  notes TEXT,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- 5. PENCATATAN OPERASIONAL (14 TABEL)
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.population_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  farm_id UUID NOT NULL REFERENCES public.farms(id) ON DELETE CASCADE,
  group_id UUID REFERENCES public.animal_groups(id) ON DELETE CASCADE,
  animal_id UUID REFERENCES public.animals(id) ON DELETE CASCADE,
  housing_unit_id UUID REFERENCES public.housing_units(id) ON DELETE SET NULL,
  event_date DATE NOT NULL,
  event_type TEXT NOT NULL CHECK (event_type IN ('initial', 'addition', 'birth', 'mortality', 'cull', 'sale', 'transfer_out', 'transfer_in')),
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  total_weight_kg NUMERIC(12,3) CHECK (total_weight_kg IS NULL OR total_weight_kg >= 0),
  cause_or_reason TEXT,
  reference_code TEXT,
  notes TEXT,
  idempotency_key TEXT UNIQUE,
  version INTEGER NOT NULL DEFAULT 1,
  recorded_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT population_events_target_xor CHECK (
    (animal_id IS NOT NULL AND group_id IS NULL AND quantity = 1) OR
    (animal_id IS NULL AND group_id IS NOT NULL)
  )
);

CREATE TABLE IF NOT EXISTS public.weight_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  farm_id UUID NOT NULL REFERENCES public.farms(id) ON DELETE CASCADE,
  animal_id UUID REFERENCES public.animals(id) ON DELETE CASCADE,
  group_id UUID REFERENCES public.animal_groups(id) ON DELETE CASCADE,
  record_date DATE NOT NULL,
  measurement_mode TEXT NOT NULL CHECK (measurement_mode IN ('individual', 'group_sampling', 'group_bulk')),
  age_days INTEGER CHECK (age_days IS NULL OR age_days >= 0),
  sample_size INTEGER NOT NULL DEFAULT 1 CHECK (sample_size > 0),
  weight_kg NUMERIC(10,4) NOT NULL CHECK (weight_kg > 0),
  min_weight_kg NUMERIC(10,4) CHECK (min_weight_kg IS NULL OR min_weight_kg > 0),
  max_weight_kg NUMERIC(10,4) CHECK (max_weight_kg IS NULL OR max_weight_kg > 0),
  height_cm NUMERIC(8,2) CHECK (height_cm IS NULL OR height_cm > 0),
  body_condition_score NUMERIC(3,1) CHECK (body_condition_score IS NULL OR (body_condition_score >= 1.0 AND body_condition_score <= 5.0)),
  weighing_method TEXT,
  recorded_by_name TEXT,
  notes TEXT,
  idempotency_key TEXT UNIQUE,
  version INTEGER NOT NULL DEFAULT 1,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT weight_records_target_xor CHECK (
    (animal_id IS NOT NULL AND group_id IS NULL AND measurement_mode = 'individual' AND sample_size = 1) OR
    (animal_id IS NULL AND group_id IS NOT NULL AND measurement_mode IN ('group_sampling', 'group_bulk'))
  )
);

CREATE TABLE IF NOT EXISTS public.feed_materials (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  farm_id UUID NOT NULL REFERENCES public.farms(id) ON DELETE CASCADE,
  supplier_id UUID REFERENCES public.suppliers(id) ON DELETE SET NULL,
  inventory_item_id UUID REFERENCES public.inventory_items(id) ON DELETE SET NULL,
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('hijauan', 'rumput', 'leguminosa', 'silase', 'hay', 'konsentrat', 'biji_bijian', 'sumber_protein', 'pakan_jadi', 'mineral', 'suplemen', 'lainnya')),
  unit TEXT NOT NULL DEFAULT 'kg',
  dry_matter_pct NUMERIC(5,2) CHECK (dry_matter_pct IS NULL OR (dry_matter_pct >= 0 AND dry_matter_pct <= 100)),
  energy_kcal_per_kg NUMERIC(10,2) CHECK (energy_kcal_per_kg IS NULL OR energy_kcal_per_kg >= 0),
  tdn_pct NUMERIC(5,2) CHECK (tdn_pct IS NULL OR (tdn_pct >= 0 AND tdn_pct <= 100)),
  crude_protein_pct NUMERIC(5,2) CHECK (crude_protein_pct IS NULL OR (crude_protein_pct >= 0 AND crude_protein_pct <= 100)),
  crude_fiber_pct NUMERIC(5,2) CHECK (crude_fiber_pct IS NULL OR (crude_fiber_pct >= 0 AND crude_fiber_pct <= 100)),
  crude_fat_pct NUMERIC(5,2) CHECK (crude_fat_pct IS NULL OR (crude_fat_pct >= 0 AND crude_fat_pct <= 100)),
  calcium_pct NUMERIC(5,2) CHECK (calcium_pct IS NULL OR (calcium_pct >= 0 AND calcium_pct <= 100)),
  phosphorus_pct NUMERIC(5,2) CHECK (phosphorus_pct IS NULL OR (phosphorus_pct >= 0 AND phosphorus_pct <= 100)),
  unit_price NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (unit_price >= 0),
  supplier_name TEXT,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
  is_demo BOOLEAN NOT NULL DEFAULT FALSE,
  version INTEGER NOT NULL DEFAULT 1,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (farm_id, code)
);

CREATE TABLE IF NOT EXISTS public.feed_formulations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  farm_id UUID NOT NULL REFERENCES public.farms(id) ON DELETE CASCADE,
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  target_livestock_group TEXT NOT NULL CHECK (target_livestock_group IN ('avian', 'ruminant', 'monogastric')),
  target_species_id UUID REFERENCES public.species(id) ON DELETE SET NULL,
  production_phase TEXT NOT NULL,
  target_energy_kcal NUMERIC(10,2),
  target_tdn_pct NUMERIC(5,2),
  target_protein_pct NUMERIC(5,2),
  target_max_fiber_pct NUMERIC(5,2),
  batch_size_kg NUMERIC(12,2) NOT NULL DEFAULT 100 CHECK (batch_size_kg > 0),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('draft', 'active', 'archived')),
  notes TEXT,
  version INTEGER NOT NULL DEFAULT 1,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (farm_id, code)
);

CREATE TABLE IF NOT EXISTS public.feed_formulation_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  formulation_id UUID NOT NULL REFERENCES public.feed_formulations(id) ON DELETE CASCADE,
  feed_material_id UUID NOT NULL REFERENCES public.feed_materials(id) ON DELETE RESTRICT,
  percentage NUMERIC(6,3) NOT NULL CHECK (percentage > 0 AND percentage <= 100),
  quantity_kg NUMERIC(12,3) NOT NULL CHECK (quantity_kg > 0),
  UNIQUE (formulation_id, feed_material_id)
);

CREATE TABLE IF NOT EXISTS public.feed_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  farm_id UUID NOT NULL REFERENCES public.farms(id) ON DELETE CASCADE,
  group_id UUID REFERENCES public.animal_groups(id) ON DELETE CASCADE,
  animal_id UUID REFERENCES public.animals(id) ON DELETE CASCADE,
  housing_unit_id UUID REFERENCES public.housing_units(id) ON DELETE SET NULL,
  feed_material_id UUID REFERENCES public.feed_materials(id) ON DELETE SET NULL,
  formulation_id UUID REFERENCES public.feed_formulations(id) ON DELETE SET NULL,
  inventory_transaction_id UUID REFERENCES public.inventory_transactions(id) ON DELETE SET NULL,
  feed_date DATE NOT NULL,
  feed_name TEXT NOT NULL,
  feed_category TEXT NOT NULL,
  quantity_offered_kg NUMERIC(12,3) NOT NULL CHECK (quantity_offered_kg >= 0),
  quantity_leftover_kg NUMERIC(12,3) CHECK (quantity_leftover_kg IS NULL OR (quantity_leftover_kg >= 0 AND quantity_leftover_kg <= quantity_offered_kg)),
  quantity_consumed_kg NUMERIC(12,3) NOT NULL CHECK (quantity_consumed_kg >= 0),
  water_consumed_liters NUMERIC(12,2) CHECK (water_consumed_liters IS NULL OR water_consumed_liters >= 0),
  unit_cost NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (unit_cost >= 0),
  total_cost NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (total_cost >= 0),
  notes TEXT,
  idempotency_key TEXT UNIQUE,
  version INTEGER NOT NULL DEFAULT 1,
  recorded_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT feed_records_target_xor CHECK (
    (animal_id IS NOT NULL AND group_id IS NULL) OR
    (animal_id IS NULL AND group_id IS NOT NULL)
  )
);

CREATE TABLE IF NOT EXISTS public.health_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  farm_id UUID NOT NULL REFERENCES public.farms(id) ON DELETE CASCADE,
  animal_id UUID REFERENCES public.animals(id) ON DELETE CASCADE,
  group_id UUID REFERENCES public.animal_groups(id) ON DELETE CASCADE,
  housing_unit_id UUID REFERENCES public.housing_units(id) ON DELETE SET NULL,
  checkup_date DATE NOT NULL,
  record_type TEXT NOT NULL DEFAULT 'examination' CHECK (record_type IN ('examination', 'illness', 'reproductive_health', 'quarantine', 'follow_up')),
  affected_count INTEGER NOT NULL DEFAULT 1 CHECK (affected_count > 0),
  symptoms TEXT NOT NULL,
  tentative_diagnosis TEXT,
  diagnosis_status TEXT NOT NULL DEFAULT 'observation' CHECK (diagnosis_status IN ('observation', 'suspected', 'confirmed_vet')),
  action_taken TEXT,
  recovery_status TEXT NOT NULL DEFAULT 'under_treatment' CHECK (recovery_status IN ('under_treatment', 'improving', 'recovered', 'chronic', 'deceased')),
  examiner_name TEXT NOT NULL,
  follow_up_date DATE,
  attachment_url TEXT,
  notes TEXT,
  idempotency_key TEXT UNIQUE,
  version INTEGER NOT NULL DEFAULT 1,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT health_records_target_xor CHECK (
    (animal_id IS NOT NULL AND group_id IS NULL AND affected_count = 1) OR
    (animal_id IS NULL AND group_id IS NOT NULL)
  )
);

CREATE TABLE IF NOT EXISTS public.vaccination_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  farm_id UUID NOT NULL REFERENCES public.farms(id) ON DELETE CASCADE,
  animal_id UUID REFERENCES public.animals(id) ON DELETE CASCADE,
  group_id UUID REFERENCES public.animal_groups(id) ON DELETE CASCADE,
  inventory_item_id UUID REFERENCES public.inventory_items(id) ON DELETE SET NULL,
  vaccination_date DATE NOT NULL,
  vaccine_name TEXT NOT NULL,
  disease_target TEXT NOT NULL,
  batch_number TEXT,
  dosage TEXT NOT NULL,
  method TEXT,
  vaccinated_count INTEGER NOT NULL DEFAULT 1 CHECK (vaccinated_count > 0),
  administered_by TEXT NOT NULL,
  next_schedule_date DATE,
  cost NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (cost >= 0),
  notes TEXT,
  idempotency_key TEXT UNIQUE,
  version INTEGER NOT NULL DEFAULT 1,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT vaccination_records_target_xor CHECK (
    (animal_id IS NOT NULL AND group_id IS NULL AND vaccinated_count = 1) OR
    (animal_id IS NULL AND group_id IS NOT NULL)
  )
);

CREATE TABLE IF NOT EXISTS public.treatment_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  farm_id UUID NOT NULL REFERENCES public.farms(id) ON DELETE CASCADE,
  health_record_id UUID REFERENCES public.health_records(id) ON DELETE CASCADE,
  animal_id UUID REFERENCES public.animals(id) ON DELETE CASCADE,
  group_id UUID REFERENCES public.animal_groups(id) ON DELETE CASCADE,
  inventory_item_id UUID REFERENCES public.inventory_items(id) ON DELETE SET NULL,
  treatment_date DATE NOT NULL,
  medicine_name TEXT NOT NULL,
  dosage TEXT NOT NULL,
  administration_route TEXT,
  duration_days INTEGER CHECK (duration_days IS NULL OR duration_days > 0),
  withdrawal_period_days INTEGER NOT NULL DEFAULT 0 CHECK (withdrawal_period_days >= 0),
  safe_consumption_date DATE,
  administered_by TEXT NOT NULL,
  cost NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (cost >= 0),
  notes TEXT,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT treatment_records_target_xor CHECK (
    (animal_id IS NOT NULL AND group_id IS NULL) OR
    (animal_id IS NULL AND group_id IS NOT NULL)
  )
);

CREATE TABLE IF NOT EXISTS public.reproduction_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  farm_id UUID NOT NULL REFERENCES public.farms(id) ON DELETE CASCADE,
  species_id UUID NOT NULL REFERENCES public.species(id) ON DELETE RESTRICT,
  female_animal_id UUID NOT NULL REFERENCES public.animals(id) ON DELETE CASCADE,
  male_animal_id UUID REFERENCES public.animals(id) ON DELETE SET NULL,
  sire_straw_or_code TEXT,
  estrus_date DATE,
  mating_date DATE NOT NULL,
  mating_method TEXT NOT NULL CHECK (mating_method IN ('natural', 'artificial_insemination')),
  inseminator_name TEXT,
  service_number INTEGER NOT NULL DEFAULT 1 CHECK (service_number >= 1),
  expected_birth_date DATE,
  status TEXT NOT NULL DEFAULT 'bred' CHECK (status IN ('estrus_only', 'bred', 'pregnant', 'not_pregnant', 'birthed', 'aborted', 'failed')),
  species_specific_data JSONB NOT NULL DEFAULT '{}'::jsonb,
  notes TEXT,
  version INTEGER NOT NULL DEFAULT 1,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.pregnancy_checks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  farm_id UUID NOT NULL REFERENCES public.farms(id) ON DELETE CASCADE,
  reproduction_record_id UUID NOT NULL REFERENCES public.reproduction_records(id) ON DELETE CASCADE,
  female_animal_id UUID NOT NULL REFERENCES public.animals(id) ON DELETE CASCADE,
  check_date DATE NOT NULL,
  method TEXT NOT NULL CHECK (method IN ('rectal_palpation', 'ultrasound_usg', 'abdominal_palpation', 'non_return_estrus', 'hormone_test', 'visual')),
  result TEXT NOT NULL CHECK (result IN ('positive', 'negative', 'doubtful')),
  estimated_gestation_days INTEGER CHECK (estimated_gestation_days IS NULL OR estimated_gestation_days >= 0),
  examiner_name TEXT NOT NULL,
  notes TEXT,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.birth_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  farm_id UUID NOT NULL REFERENCES public.farms(id) ON DELETE CASCADE,
  reproduction_record_id UUID REFERENCES public.reproduction_records(id) ON DELETE SET NULL,
  female_animal_id UUID NOT NULL REFERENCES public.animals(id) ON DELETE CASCADE,
  male_animal_id UUID REFERENCES public.animals(id) ON DELETE SET NULL,
  birth_date DATE NOT NULL,
  total_born INTEGER NOT NULL CHECK (total_born >= 0),
  born_alive INTEGER NOT NULL CHECK (born_alive >= 0),
  stillborn INTEGER NOT NULL DEFAULT 0 CHECK (stillborn >= 0),
  dam_condition TEXT NOT NULL DEFAULT 'normal' CHECK (dam_condition IN ('normal', 'assisted_dystocia', 'weak', 'retained_placenta', 'critical')),
  offspring_condition TEXT,
  avg_birth_weight_kg NUMERIC(8,3) CHECK (avg_birth_weight_kg IS NULL OR avg_birth_weight_kg >= 0),
  target_weaning_date DATE,
  notes TEXT,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT birth_records_counts_check CHECK (born_alive + stillborn = total_born)
);

CREATE TABLE IF NOT EXISTS public.weaning_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  farm_id UUID NOT NULL REFERENCES public.farms(id) ON DELETE CASCADE,
  birth_record_id UUID NOT NULL REFERENCES public.birth_records(id) ON DELETE CASCADE,
  female_animal_id UUID NOT NULL REFERENCES public.animals(id) ON DELETE CASCADE,
  weaning_date DATE NOT NULL,
  weaned_count INTEGER NOT NULL CHECK (weaned_count >= 0),
  pre_weaning_mortality INTEGER NOT NULL DEFAULT 0 CHECK (pre_weaning_mortality >= 0),
  avg_weaning_weight_kg NUMERIC(8,3) CHECK (avg_weaning_weight_kg IS NULL OR avg_weaning_weight_kg >= 0),
  total_weaning_weight_kg NUMERIC(10,3) CHECK (total_weaning_weight_kg IS NULL OR total_weaning_weight_kg >= 0),
  destination_group_id UUID REFERENCES public.animal_groups(id) ON DELETE SET NULL,
  notes TEXT,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.production_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  farm_id UUID NOT NULL REFERENCES public.farms(id) ON DELETE CASCADE,
  production_category TEXT NOT NULL CHECK (production_category IN ('eggs', 'milk', 'meat_harvest', 'wool_other')),
  animal_id UUID REFERENCES public.animals(id) ON DELETE CASCADE,
  group_id UUID REFERENCES public.animal_groups(id) ON DELETE CASCADE,
  cycle_id UUID REFERENCES public.production_cycles(id) ON DELETE SET NULL,
  record_date DATE NOT NULL,
  output_unit TEXT NOT NULL CHECK (output_unit IN ('butir', 'liter', 'kg', 'ekor')),
  live_hen_population INTEGER CHECK (live_hen_population IS NULL OR live_hen_population >= 0),
  eggs_total INTEGER CHECK (eggs_total IS NULL OR eggs_total >= 0),
  eggs_normal INTEGER CHECK (eggs_normal IS NULL OR eggs_normal >= 0),
  eggs_cracked INTEGER CHECK (eggs_cracked IS NULL OR eggs_cracked >= 0),
  eggs_abnormal INTEGER CHECK (eggs_abnormal IS NULL OR eggs_abnormal >= 0),
  eggs_culled INTEGER CHECK (eggs_culled IS NULL OR eggs_culled >= 0),
  eggs_weight_kg NUMERIC(10,3) CHECK (eggs_weight_kg IS NULL OR eggs_weight_kg >= 0),
  eggs_sold INTEGER CHECK (eggs_sold IS NULL OR eggs_sold >= 0),
  lactation_period INTEGER CHECK (lactation_period IS NULL OR lactation_period >= 1),
  milk_morning_liters NUMERIC(10,2) CHECK (milk_morning_liters IS NULL OR milk_morning_liters >= 0),
  milk_noon_liters NUMERIC(10,2) CHECK (milk_noon_liters IS NULL OR milk_noon_liters >= 0),
  milk_evening_liters NUMERIC(10,2) CHECK (milk_evening_liters IS NULL OR milk_evening_liters >= 0),
  milk_quality_grade TEXT,
  total_quantity NUMERIC(12,3) NOT NULL CHECK (total_quantity >= 0),
  marketable_quantity NUMERIC(12,3) NOT NULL CHECK (marketable_quantity >= 0 AND marketable_quantity <= total_quantity),
  notes TEXT,
  idempotency_key TEXT UNIQUE,
  version INTEGER NOT NULL DEFAULT 1,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT production_records_target_xor CHECK (
    (animal_id IS NOT NULL AND group_id IS NULL) OR
    (animal_id IS NULL AND group_id IS NOT NULL)
  )
);

-- ============================================================================
-- 6. KEUANGAN DAN HPP (4 TABEL)
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.financial_categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  farm_id UUID REFERENCES public.farms(id) ON DELETE CASCADE,
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  flow_type TEXT NOT NULL CHECK (flow_type IN ('income', 'expense')),
  cost_behavior TEXT CHECK (cost_behavior IN ('fixed', 'variable')),
  cost_traceability TEXT CHECK (cost_traceability IN ('direct', 'indirect')),
  is_inventory_purchase BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.financial_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  farm_id UUID NOT NULL REFERENCES public.farms(id) ON DELETE CASCADE,
  category_id UUID NOT NULL REFERENCES public.financial_categories(id) ON DELETE RESTRICT,
  transaction_code TEXT NOT NULL,
  transaction_date DATE NOT NULL,
  flow_type TEXT NOT NULL CHECK (flow_type IN ('income', 'expense')),
  amount NUMERIC(15,2) NOT NULL CHECK (amount >= 0),
  payment_method TEXT NOT NULL DEFAULT 'transfer' CHECK (payment_method IN ('cash', 'transfer', 'credit', 'other')),
  counterparty TEXT,
  group_id UUID REFERENCES public.animal_groups(id) ON DELETE SET NULL,
  animal_id UUID REFERENCES public.animals(id) ON DELETE SET NULL,
  cycle_id UUID REFERENCES public.production_cycles(id) ON DELETE SET NULL,
  inventory_transaction_id UUID REFERENCES public.inventory_transactions(id) ON DELETE SET NULL,
  description TEXT NOT NULL,
  document_url TEXT,
  is_demo BOOLEAN NOT NULL DEFAULT FALSE,
  version INTEGER NOT NULL DEFAULT 1,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT financial_transactions_target_mutex CHECK (NOT (animal_id IS NOT NULL AND group_id IS NOT NULL)),
  UNIQUE (farm_id, transaction_code)
);

CREATE TABLE IF NOT EXISTS public.production_cost_allocations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  farm_id UUID NOT NULL REFERENCES public.farms(id) ON DELETE CASCADE,
  allocation_date DATE NOT NULL,
  source_type TEXT NOT NULL CHECK (source_type IN ('inventory_usage', 'direct_expense', 'overhead_allocation', 'seed_acquisition')),
  financial_transaction_id UUID REFERENCES public.financial_transactions(id) ON DELETE CASCADE,
  inventory_transaction_id UUID REFERENCES public.inventory_transactions(id) ON DELETE CASCADE,
  cost_behavior TEXT NOT NULL CHECK (cost_behavior IN ('fixed', 'variable')),
  cost_traceability TEXT NOT NULL CHECK (cost_traceability IN ('direct', 'indirect')),
  target_output_type TEXT NOT NULL CHECK (target_output_type IN ('live_weight_kg', 'eggs_butir', 'milk_liter', 'head_ekor')),
  group_id UUID REFERENCES public.animal_groups(id) ON DELETE SET NULL,
  animal_id UUID REFERENCES public.animals(id) ON DELETE SET NULL,
  cycle_id UUID REFERENCES public.production_cycles(id) ON DELETE SET NULL,
  allocated_amount NUMERIC(15,2) NOT NULL CHECK (allocated_amount >= 0),
  notes TEXT,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT cost_allocations_target_mutex CHECK (NOT (animal_id IS NOT NULL AND group_id IS NOT NULL))
);

CREATE TABLE IF NOT EXISTS public.sales_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  farm_id UUID NOT NULL REFERENCES public.farms(id) ON DELETE CASCADE,
  financial_transaction_id UUID REFERENCES public.financial_transactions(id) ON DELETE SET NULL,
  sale_date DATE NOT NULL,
  product_type TEXT NOT NULL CHECK (product_type IN ('live_animal', 'eggs', 'milk', 'manure_byproduct', 'other')),
  group_id UUID REFERENCES public.animal_groups(id) ON DELETE SET NULL,
  animal_id UUID REFERENCES public.animals(id) ON DELETE SET NULL,
  buyer_name TEXT NOT NULL,
  quantity NUMERIC(12,3) NOT NULL CHECK (quantity > 0),
  unit TEXT NOT NULL CHECK (unit IN ('ekor', 'kg', 'butir', 'liter', 'sak', 'unit')),
  total_live_weight_kg NUMERIC(12,3) CHECK (total_live_weight_kg IS NULL OR total_live_weight_kg >= 0),
  unit_price NUMERIC(14,2) NOT NULL CHECK (unit_price >= 0),
  total_price NUMERIC(15,2) NOT NULL CHECK (total_price >= 0),
  notes TEXT,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT sales_records_target_mutex CHECK (NOT (animal_id IS NOT NULL AND group_id IS NOT NULL))
);

-- ============================================================================
-- 7. PENGINGAT, AUDIT, DAN KONFLIK SINKRONISASI (4 TABEL)
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.tasks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  farm_id UUID NOT NULL REFERENCES public.farms(id) ON DELETE CASCADE,
  task_category TEXT NOT NULL CHECK (task_category IN ('vaccination', 'health_checkup', 'reproduction', 'feeding', 'weighing', 'harvest', 'inventory', 'other')),
  title TEXT NOT NULL,
  description TEXT,
  due_date DATE NOT NULL,
  priority TEXT NOT NULL DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high', 'urgent')),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'in_progress', 'completed', 'skipped')),
  animal_id UUID REFERENCES public.animals(id) ON DELETE SET NULL,
  group_id UUID REFERENCES public.animal_groups(id) ON DELETE SET NULL,
  assigned_to UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  completed_at TIMESTAMPTZ,
  version INTEGER NOT NULL DEFAULT 1,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT tasks_target_mutex CHECK (NOT (animal_id IS NOT NULL AND group_id IS NOT NULL))
);

CREATE TABLE IF NOT EXISTS public.notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  farm_id UUID NOT NULL REFERENCES public.farms(id) ON DELETE CASCADE,
  user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
  severity TEXT NOT NULL DEFAULT 'info' CHECK (severity IN ('info', 'warning', 'danger', 'success')),
  category TEXT NOT NULL,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  action_url TEXT,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  farm_id UUID REFERENCES public.farms(id) ON DELETE CASCADE,
  actor_user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  actor_name TEXT,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  action TEXT NOT NULL CHECK (action IN ('create', 'update', 'delete', 'sync', 'conflict_resolved', 'role_change', 'login')),
  before_data JSONB,
  after_data JSONB,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.sync_conflicts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  farm_id UUID NOT NULL REFERENCES public.farms(id) ON DELETE CASCADE,
  user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  mutation_id UUID NOT NULL,
  idempotency_key TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id UUID NOT NULL,
  operation_type TEXT NOT NULL CHECK (operation_type IN ('create', 'update', 'delete')),
  client_base_version INTEGER NOT NULL,
  server_current_version INTEGER NOT NULL,
  client_payload JSONB NOT NULL,
  server_snapshot JSONB NOT NULL,
  client_timestamp TIMESTAMPTZ NOT NULL,
  detected_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  resolution_status TEXT NOT NULL DEFAULT 'unresolved' CHECK (resolution_status IN ('unresolved', 'accepted_client', 'kept_server', 'merged')),
  resolved_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  resolved_at TIMESTAMPTZ,
  resolution_notes TEXT
);

-- ============================================================================
-- 8. INDEXES UNTUK KINERJA QUERY & FILTER
-- ============================================================================

CREATE INDEX IF NOT EXISTS idx_farm_members_user ON public.farm_members(user_id, is_active);
CREATE INDEX IF NOT EXISTS idx_farm_members_farm ON public.farm_members(farm_id, role_code);
CREATE INDEX IF NOT EXISTS idx_farm_locations_farm ON public.farm_locations(farm_id, location_type);
CREATE INDEX IF NOT EXISTS idx_housing_units_farm ON public.housing_units(farm_id, status);
CREATE INDEX IF NOT EXISTS idx_animal_groups_farm_species ON public.animal_groups(farm_id, species_id, status);
CREATE INDEX IF NOT EXISTS idx_animals_farm_species ON public.animals(farm_id, species_id, status);
CREATE INDEX IF NOT EXISTS idx_animals_housing ON public.animals(housing_unit_id);
CREATE INDEX IF NOT EXISTS idx_population_events_farm_date ON public.population_events(farm_id, event_date DESC);
CREATE INDEX IF NOT EXISTS idx_population_events_group ON public.population_events(group_id, event_date);
CREATE INDEX IF NOT EXISTS idx_weight_records_farm_date ON public.weight_records(farm_id, record_date DESC);
CREATE INDEX IF NOT EXISTS idx_weight_records_animal ON public.weight_records(animal_id, record_date);
CREATE INDEX IF NOT EXISTS idx_weight_records_group ON public.weight_records(group_id, record_date);
CREATE INDEX IF NOT EXISTS idx_feed_records_farm_date ON public.feed_records(farm_id, feed_date DESC);
CREATE INDEX IF NOT EXISTS idx_health_records_farm_date ON public.health_records(farm_id, checkup_date DESC);
CREATE INDEX IF NOT EXISTS idx_vaccination_records_farm_next ON public.vaccination_records(farm_id, next_schedule_date);
CREATE INDEX IF NOT EXISTS idx_reproduction_records_farm_female ON public.reproduction_records(farm_id, female_animal_id, mating_date DESC);
CREATE INDEX IF NOT EXISTS idx_production_records_farm_cat_date ON public.production_records(farm_id, production_category, record_date DESC);
CREATE INDEX IF NOT EXISTS idx_inventory_items_farm_cat ON public.inventory_items(farm_id, item_category);
CREATE INDEX IF NOT EXISTS idx_inventory_tx_item_date ON public.inventory_transactions(inventory_item_id, transaction_date DESC);
CREATE INDEX IF NOT EXISTS idx_financial_tx_farm_date ON public.financial_transactions(farm_id, flow_type, transaction_date DESC);
CREATE INDEX IF NOT EXISTS idx_cost_allocations_farm_group ON public.production_cost_allocations(farm_id, group_id, cycle_id);
CREATE INDEX IF NOT EXISTS idx_tasks_farm_due ON public.tasks(farm_id, status, due_date);
CREATE INDEX IF NOT EXISTS idx_audit_logs_farm_created ON public.audit_logs(farm_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_sync_conflicts_farm_status ON public.sync_conflicts(farm_id, resolution_status);

-- ============================================================================
-- 9. TRIGGERS UPDATED_AT & VERSIONING
-- ============================================================================

DROP TRIGGER IF EXISTS trg_profiles_updated ON public.profiles;
CREATE TRIGGER trg_profiles_updated BEFORE UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'farms', 'farm_locations', 'housing_units', 'production_cycles',
    'animal_groups', 'animals', 'population_events', 'weight_records',
    'feed_materials', 'feed_formulations', 'feed_records', 'health_records',
    'vaccination_records', 'reproduction_records', 'production_records',
    'inventory_items', 'financial_transactions', 'tasks'
  ] LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS trg_%I_ver ON public.%I;', tbl, tbl);
    EXECUTE format('CREATE TRIGGER trg_%I_ver BEFORE UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at_and_version();', tbl, tbl);
  END LOOP;
END $$;
