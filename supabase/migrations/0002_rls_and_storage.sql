-- ============================================================================
-- FarmTrack Multi-Ternak — Migration 0002: Row Level Security (RLS) & Storage
-- Enforces strict farm isolation and 6-tier Role-Based Access Control (RBAC):
--   owner | administrator | manager | operator | technical_staff | viewer
-- ============================================================================

-- Ensure standard Supabase Postgres roles exist when running in standalone Postgres / PGlite
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    CREATE ROLE anon NOLOGIN;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    CREATE ROLE authenticated NOLOGIN;
  END IF;
END $$;

GRANT USAGE ON SCHEMA public, auth TO anon, authenticated;
GRANT SELECT ON ALL TABLES IN SCHEMA auth TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated;
GRANT SELECT ON public.roles, public.species, public.breeds, public.production_types TO anon;

-- ============================================================================
-- 1. SECURITY HELPER FUNCTIONS (SECURITY DEFINER, SAFE SEARCH_PATH)
-- ============================================================================

CREATE OR REPLACE FUNCTION public.is_farm_member(target_farm_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.farm_members fm
    WHERE fm.farm_id = target_farm_id
      AND fm.user_id = auth.uid()
      AND fm.is_active = TRUE
  );
$$;

CREATE OR REPLACE FUNCTION public.has_farm_role(target_farm_id UUID, allowed_roles TEXT[])
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.farm_members fm
    WHERE fm.farm_id = target_farm_id
      AND fm.user_id = auth.uid()
      AND fm.is_active = TRUE
      AND fm.role_code = ANY(allowed_roles)
  );
$$;

-- Convenience role arrays:
-- Admin tier (farm settings, member management, deletions): owner, administrator
-- Management tier (master data, finance, cost allocations, formulations): owner, administrator, manager
-- Operational tier (daily livestock, feed, weight, health, reproduction, production, inventory usage, tasks): owner, administrator, manager, operator, technical_staff
-- Read tier: any active farm member (including viewer)

GRANT EXECUTE ON FUNCTION public.is_farm_member(UUID) TO authenticated, anon;
GRANT EXECUTE ON FUNCTION public.has_farm_role(UUID, TEXT[]) TO authenticated, anon;

-- ============================================================================
-- 2. ENABLE RLS ON ALL TABLES
-- ============================================================================

DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'roles', 'profiles', 'farms', 'farm_members', 'farm_invitations',
    'farm_locations', 'housing_units', 'species', 'breeds', 'production_types',
    'production_cycles', 'animal_groups', 'animals', 'animal_movements',
    'population_events', 'weight_records', 'feed_materials', 'feed_formulations',
    'feed_formulation_items', 'feed_records', 'health_records', 'vaccination_records',
    'treatment_records', 'reproduction_records', 'pregnancy_checks', 'birth_records',
    'weaning_records', 'production_records', 'suppliers', 'inventory_items',
    'inventory_lots', 'inventory_transactions', 'financial_categories',
    'financial_transactions', 'production_cost_allocations', 'sales_records',
    'tasks', 'notifications', 'audit_logs', 'sync_conflicts'
  ] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', tbl);
  END LOOP;
END $$;

-- ============================================================================
-- 3. GLOBAL REFERENCE TABLES (READABLE BY AUTHENTICATED, WRITABLE BY ADMIN)
-- ============================================================================

DROP POLICY IF EXISTS roles_select_all ON public.roles;
CREATE POLICY roles_select_all ON public.roles FOR SELECT USING (TRUE);

DROP POLICY IF EXISTS species_select_all ON public.species;
CREATE POLICY species_select_all ON public.species FOR SELECT USING (TRUE);

DROP POLICY IF EXISTS breeds_select_all ON public.breeds;
CREATE POLICY breeds_select_all ON public.breeds FOR SELECT USING (TRUE);

DROP POLICY IF EXISTS production_types_select_all ON public.production_types;
CREATE POLICY production_types_select_all ON public.production_types FOR SELECT USING (TRUE);

-- ============================================================================
-- 4. USER PROFILES & ORGANIZATIONS POLICIES
-- ============================================================================

DROP POLICY IF EXISTS profiles_select_self_or_coworker ON public.profiles;
CREATE POLICY profiles_select_self_or_coworker ON public.profiles
  FOR SELECT TO authenticated
  USING (
    id = auth.uid()
    OR EXISTS (
      SELECT 1
      FROM public.farm_members my_fm
      JOIN public.farm_members their_fm ON my_fm.farm_id = their_fm.farm_id
      WHERE my_fm.user_id = auth.uid()
        AND my_fm.is_active = TRUE
        AND their_fm.user_id = profiles.id
    )
  );

DROP POLICY IF EXISTS profiles_insert_self ON public.profiles;
CREATE POLICY profiles_insert_self ON public.profiles
  FOR INSERT TO authenticated
  WITH CHECK (id = auth.uid());

DROP POLICY IF EXISTS profiles_update_self ON public.profiles;
CREATE POLICY profiles_update_self ON public.profiles
  FOR UPDATE TO authenticated
  USING (id = auth.uid())
  WITH CHECK (id = auth.uid());

-- Farms: user can view farms they belong to; any authenticated user can create a new farm they own
DROP POLICY IF EXISTS farms_select_member ON public.farms;
CREATE POLICY farms_select_member ON public.farms
  FOR SELECT TO authenticated
  USING (public.is_farm_member(id) OR owner_user_id = auth.uid());

DROP POLICY IF EXISTS farms_insert_authenticated ON public.farms;
CREATE POLICY farms_insert_authenticated ON public.farms
  FOR INSERT TO authenticated
  WITH CHECK (owner_user_id = auth.uid() OR created_by = auth.uid());

DROP POLICY IF EXISTS farms_update_admin ON public.farms;
CREATE POLICY farms_update_admin ON public.farms
  FOR UPDATE TO authenticated
  USING (public.has_farm_role(id, ARRAY['owner', 'administrator']))
  WITH CHECK (public.has_farm_role(id, ARRAY['owner', 'administrator']));

DROP POLICY IF EXISTS farms_delete_owner ON public.farms;
CREATE POLICY farms_delete_owner ON public.farms
  FOR DELETE TO authenticated
  USING (public.has_farm_role(id, ARRAY['owner']));

-- Farm members
DROP POLICY IF EXISTS farm_members_select ON public.farm_members;
CREATE POLICY farm_members_select ON public.farm_members
  FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.is_farm_member(farm_id));

DROP POLICY IF EXISTS farm_members_insert ON public.farm_members;
CREATE POLICY farm_members_insert ON public.farm_members
  FOR INSERT TO authenticated
  WITH CHECK (
    public.has_farm_role(farm_id, ARRAY['owner', 'administrator'])
    OR (
      user_id = auth.uid()
      AND role_code = 'owner'
      AND EXISTS (SELECT 1 FROM public.farms f WHERE f.id = farm_id AND f.owner_user_id = auth.uid())
    )
  );

DROP POLICY IF EXISTS farm_members_update ON public.farm_members;
CREATE POLICY farm_members_update ON public.farm_members
  FOR UPDATE TO authenticated
  USING (public.has_farm_role(farm_id, ARRAY['owner', 'administrator']))
  WITH CHECK (
    -- Only owner can grant/modify owner role
    (role_code <> 'owner' AND public.has_farm_role(farm_id, ARRAY['owner', 'administrator']))
    OR public.has_farm_role(farm_id, ARRAY['owner'])
  );

DROP POLICY IF EXISTS farm_members_delete ON public.farm_members;
CREATE POLICY farm_members_delete ON public.farm_members
  FOR DELETE TO authenticated
  USING (public.has_farm_role(farm_id, ARRAY['owner']));

-- Farm invitations
DROP POLICY IF EXISTS farm_invitations_select ON public.farm_invitations;
CREATE POLICY farm_invitations_select ON public.farm_invitations
  FOR SELECT TO authenticated
  USING (public.has_farm_role(farm_id, ARRAY['owner', 'administrator', 'manager']));

DROP POLICY IF EXISTS farm_invitations_write ON public.farm_invitations;
CREATE POLICY farm_invitations_write ON public.farm_invitations
  FOR ALL TO authenticated
  USING (public.has_farm_role(farm_id, ARRAY['owner', 'administrator']))
  WITH CHECK (public.has_farm_role(farm_id, ARRAY['owner', 'administrator']));

-- ============================================================================
-- 5. MANAGEMENT-TIER FARM TABLES
--    SELECT: all active farm members (including viewer)
--    INSERT/UPDATE: owner, administrator, manager
--    DELETE: owner, administrator
-- ============================================================================

DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'farm_locations', 'housing_units', 'production_cycles',
    'feed_materials', 'feed_formulations', 'suppliers',
    'inventory_items', 'inventory_lots',
    'financial_transactions', 'production_cost_allocations', 'sales_records'
  ] LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I_select ON public.%I;', tbl, tbl);
    EXECUTE format(
      'CREATE POLICY %I_select ON public.%I FOR SELECT TO authenticated USING (public.is_farm_member(farm_id));',
      tbl, tbl
    );

    EXECUTE format('DROP POLICY IF EXISTS %I_insert ON public.%I;', tbl, tbl);
    EXECUTE format(
      'CREATE POLICY %I_insert ON public.%I FOR INSERT TO authenticated WITH CHECK (public.has_farm_role(farm_id, ARRAY[''owner'',''administrator'',''manager'']));',
      tbl, tbl
    );

    EXECUTE format('DROP POLICY IF EXISTS %I_update ON public.%I;', tbl, tbl);
    EXECUTE format(
      'CREATE POLICY %I_update ON public.%I FOR UPDATE TO authenticated USING (public.has_farm_role(farm_id, ARRAY[''owner'',''administrator'',''manager''])) WITH CHECK (public.has_farm_role(farm_id, ARRAY[''owner'',''administrator'',''manager'']));',
      tbl, tbl
    );

    EXECUTE format('DROP POLICY IF EXISTS %I_delete ON public.%I;', tbl, tbl);
    EXECUTE format(
      'CREATE POLICY %I_delete ON public.%I FOR DELETE TO authenticated USING (public.has_farm_role(farm_id, ARRAY[''owner'',''administrator'']));',
      tbl, tbl
    );
  END LOOP;
END $$;

-- Feed formulation items inherit farm access from parent formulation
DROP POLICY IF EXISTS feed_formulation_items_select ON public.feed_formulation_items;
CREATE POLICY feed_formulation_items_select ON public.feed_formulation_items
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.feed_formulations ff
      WHERE ff.id = formulation_id AND public.is_farm_member(ff.farm_id)
    )
  );

DROP POLICY IF EXISTS feed_formulation_items_write ON public.feed_formulation_items;
CREATE POLICY feed_formulation_items_write ON public.feed_formulation_items
  FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.feed_formulations ff
      WHERE ff.id = formulation_id
        AND public.has_farm_role(ff.farm_id, ARRAY['owner', 'administrator', 'manager', 'technical_staff'])
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.feed_formulations ff
      WHERE ff.id = formulation_id
        AND public.has_farm_role(ff.farm_id, ARRAY['owner', 'administrator', 'manager', 'technical_staff'])
    )
  );

-- Financial categories: global categories (farm_id IS NULL) readable by all; custom farm categories scoped by farm_id
DROP POLICY IF EXISTS financial_categories_select ON public.financial_categories;
CREATE POLICY financial_categories_select ON public.financial_categories
  FOR SELECT TO authenticated
  USING (farm_id IS NULL OR public.is_farm_member(farm_id));

DROP POLICY IF EXISTS financial_categories_write ON public.financial_categories;
CREATE POLICY financial_categories_write ON public.financial_categories
  FOR ALL TO authenticated
  USING (farm_id IS NOT NULL AND public.has_farm_role(farm_id, ARRAY['owner', 'administrator', 'manager']))
  WITH CHECK (farm_id IS NOT NULL AND public.has_farm_role(farm_id, ARRAY['owner', 'administrator', 'manager']));

-- ============================================================================
-- 6. OPERATIONAL-TIER FARM TABLES
--    SELECT: all active farm members (including viewer)
--    INSERT/UPDATE: owner, administrator, manager, operator, technical_staff
--    DELETE: owner, administrator, manager
--    (Viewer NEVER gets INSERT/UPDATE/DELETE!)
-- ============================================================================

DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'animal_groups', 'animals', 'animal_movements',
    'population_events', 'weight_records', 'feed_records',
    'health_records', 'vaccination_records', 'treatment_records',
    'reproduction_records', 'pregnancy_checks', 'birth_records',
    'weaning_records', 'production_records', 'inventory_transactions',
    'tasks', 'sync_conflicts'
  ] LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I_select ON public.%I;', tbl, tbl);
    EXECUTE format(
      'CREATE POLICY %I_select ON public.%I FOR SELECT TO authenticated USING (public.is_farm_member(farm_id));',
      tbl, tbl
    );

    EXECUTE format('DROP POLICY IF EXISTS %I_insert ON public.%I;', tbl, tbl);
    EXECUTE format(
      'CREATE POLICY %I_insert ON public.%I FOR INSERT TO authenticated WITH CHECK (public.has_farm_role(farm_id, ARRAY[''owner'',''administrator'',''manager'',''operator'',''technical_staff'']));',
      tbl, tbl
    );

    EXECUTE format('DROP POLICY IF EXISTS %I_update ON public.%I;', tbl, tbl);
    EXECUTE format(
      'CREATE POLICY %I_update ON public.%I FOR UPDATE TO authenticated USING (public.has_farm_role(farm_id, ARRAY[''owner'',''administrator'',''manager'',''operator'',''technical_staff''])) WITH CHECK (public.has_farm_role(farm_id, ARRAY[''owner'',''administrator'',''manager'',''operator'',''technical_staff'']));',
      tbl, tbl
    );

    EXECUTE format('DROP POLICY IF EXISTS %I_delete ON public.%I;', tbl, tbl);
    EXECUTE format(
      'CREATE POLICY %I_delete ON public.%I FOR DELETE TO authenticated USING (public.has_farm_role(farm_id, ARRAY[''owner'',''administrator'',''manager'']));',
      tbl, tbl
    );
  END LOOP;
END $$;

-- Notifications & Audit Logs
DROP POLICY IF EXISTS notifications_select ON public.notifications;
CREATE POLICY notifications_select ON public.notifications
  FOR SELECT TO authenticated
  USING (public.is_farm_member(farm_id) AND (user_id IS NULL OR user_id = auth.uid()));

DROP POLICY IF EXISTS notifications_update ON public.notifications;
CREATE POLICY notifications_update ON public.notifications
  FOR UPDATE TO authenticated
  USING (public.is_farm_member(farm_id) AND (user_id IS NULL OR user_id = auth.uid()))
  WITH CHECK (public.is_farm_member(farm_id));

DROP POLICY IF EXISTS notifications_insert ON public.notifications;
CREATE POLICY notifications_insert ON public.notifications
  FOR INSERT TO authenticated
  WITH CHECK (public.has_farm_role(farm_id, ARRAY['owner', 'administrator', 'manager', 'operator', 'technical_staff']));

-- Audit logs are append-only for active operational/admin members and readable by members (immutable: no UPDATE/DELETE policy)
DROP POLICY IF EXISTS audit_logs_select ON public.audit_logs;
CREATE POLICY audit_logs_select ON public.audit_logs
  FOR SELECT TO authenticated
  USING (farm_id IS NOT NULL AND public.is_farm_member(farm_id));

DROP POLICY IF EXISTS audit_logs_insert ON public.audit_logs;
CREATE POLICY audit_logs_insert ON public.audit_logs
  FOR INSERT TO authenticated
  WITH CHECK (
    farm_id IS NOT NULL
    AND public.has_farm_role(farm_id, ARRAY['owner', 'administrator', 'manager', 'operator', 'technical_staff'])
  );

-- ============================================================================
-- 7. PRIVATE STORAGE BUCKET & FARM-SCOPED POLICIES
--    Path convention: <farm_id>/<category>/<filename>
--    Categories: animals, housing, health, transactions, documents
-- ============================================================================

CREATE SCHEMA IF NOT EXISTS storage;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'storage' AND table_name = 'buckets'
  ) THEN
    CREATE TABLE storage.buckets (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL UNIQUE,
      public BOOLEAN NOT NULL DEFAULT FALSE,
      file_size_limit BIGINT,
      allowed_mime_types TEXT[],
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'storage' AND table_name = 'objects'
  ) THEN
    CREATE TABLE storage.objects (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      bucket_id TEXT NOT NULL REFERENCES storage.buckets(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      owner UUID,
      metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE (bucket_id, name)
    );
  END IF;
END $$;

GRANT USAGE ON SCHEMA storage TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA storage TO authenticated;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'farm-vault',
  'farm-vault',
  FALSE,
  10485760,
  ARRAY['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
)
ON CONFLICT (id) DO UPDATE SET public = FALSE;

ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS storage_farm_vault_select ON storage.objects;
CREATE POLICY storage_farm_vault_select ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'farm-vault'
    AND (string_to_array(name, '/'))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    AND public.is_farm_member(((string_to_array(name, '/'))[1])::uuid)
  );

DROP POLICY IF EXISTS storage_farm_vault_insert ON storage.objects;
CREATE POLICY storage_farm_vault_insert ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'farm-vault'
    AND (string_to_array(name, '/'))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    AND public.has_farm_role(
      ((string_to_array(name, '/'))[1])::uuid,
      ARRAY['owner', 'administrator', 'manager', 'operator', 'technical_staff']
    )
  );

DROP POLICY IF EXISTS storage_farm_vault_delete ON storage.objects;
CREATE POLICY storage_farm_vault_delete ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'farm-vault'
    AND (string_to_array(name, '/'))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    AND public.has_farm_role(
      ((string_to_array(name, '/'))[1])::uuid,
      ARRAY['owner', 'administrator', 'manager']
    )
  );
