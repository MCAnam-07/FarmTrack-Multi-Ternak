import crypto from 'node:crypto';
import type { Transaction } from '@electric-sql/pglite';
import { getLocalPg, withRlsUser } from '@/lib/db/local-pg';
import { isSupabaseConfigured } from '@/lib/supabase/config';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { assertPermission } from '@/lib/permissions/rbac';
import { computeNextInventoryLedgerStep } from '@/lib/calculations/finance-hpp';
import { validateHousingCapacity } from '@/lib/calculations/livestock-metrics';
import {
  animalGroupSchema,
  animalMovementSchema,
  animalSchema,
  birthRecordSchema,
  eggProductionSchema,
  farmLocationSchema,
  farmSchema,
  feedFormulationSchema,
  feedMaterialSchema,
  feedRecordSchema,
  financialTransactionSchema,
  healthRecordSchema,
  housingUnitSchema,
  inventoryItemSchema,
  inventoryTransactionSchema,
  milkProductionSchema,
  populationEventSchema,
  pregnancyCheckSchema,
  reproductionMatingSchema,
  taskSchema,
  vaccinationRecordSchema,
  weaningRecordSchema,
  weightRecordSchema,
} from '@/lib/validations/farm-domain';
import type {
  AnimalGroupRecord,
  AnimalRecord,
  BreedRecord,
  FarmLocationRecord,
  FarmSummary,
  HousingUnitRecord,
  LivestockGroup,
  SpeciesRecord,
  SyncConflictRecord,
  UserRoleCode,
} from '@/types/domain';

export interface WorkspaceSnapshot {
  farm: FarmSummary;
  species: SpeciesRecord[];
  breeds: BreedRecord[];
  locations: FarmLocationRecord[];
  housingUnits: HousingUnitRecord[];
  cycles: Array<Record<string, unknown>>;
  groups: AnimalGroupRecord[];
  animals: AnimalRecord[];
  movements: Array<Record<string, unknown>>;
  populationEvents: Array<Record<string, unknown>>;
  weightRecords: Array<Record<string, unknown>>;
  feedMaterials: Array<Record<string, unknown>>;
  feedFormulations: Array<Record<string, unknown>>;
  feedRecords: Array<Record<string, unknown>>;
  healthRecords: Array<Record<string, unknown>>;
  treatmentRecords: Array<Record<string, unknown>>;
  vaccinationRecords: Array<Record<string, unknown>>;
  reproductionRecords: Array<Record<string, unknown>>;
  pregnancyChecks: Array<Record<string, unknown>>;
  birthRecords: Array<Record<string, unknown>>;
  weaningRecords: Array<Record<string, unknown>>;
  productionRecords: Array<Record<string, unknown>>;
  suppliers: Array<Record<string, unknown>>;
  inventoryItems: Array<Record<string, unknown>>;
  inventoryTransactions: Array<Record<string, unknown>>;
  financialCategories: Array<Record<string, unknown>>;
  financialTransactions: Array<Record<string, unknown>>;
  costAllocations: Array<Record<string, unknown>>;
  salesRecords: Array<Record<string, unknown>>;
  tasks: Array<Record<string, unknown>>;
  notifications: Array<Record<string, unknown>>;
  members: Array<Record<string, unknown>>;
  roles: Array<Record<string, unknown>>;
  auditLogs: Array<Record<string, unknown>>;
  syncConflicts: SyncConflictRecord[];
}

export async function getFarmWorkspaceSnapshot(
  userId: string,
  farmId: string,
  options?: { backendMode?: 'supabase_cloud' | 'local_postgres_demo' }
): Promise<WorkspaceSnapshot> {
  const useSupabase = options?.backendMode
    ? options.backendMode === 'supabase_cloud'
    : isSupabaseConfigured();

  if (useSupabase) {
    const supabase = await createSupabaseServerClient();
    if (!supabase) throw new Error('Koneksi Supabase tidak tersedia.');

    const [
      farmRes,
      speciesRes,
      breedsRes,
      locationsRes,
      housingRes,
      cyclesRes,
      groupsRes,
      animalsRes,
      movementsRes,
      popRes,
      weightRes,
      feedMatRes,
      feedFormRes,
      feedRecRes,
      healthRes,
      treatRes,
      vaccRes,
      reproRes,
      pregRes,
      birthRes,
      weanRes,
      prodRes,
      suppRes,
      invItemRes,
      invTxRes,
      finCatRes,
      finTxRes,
      costAllocRes,
      salesRes,
      tasksRes,
      notifRes,
      membersRes,
      rolesRes,
      auditRes,
      conflictsRes,
    ] = await Promise.all([
      supabase.from('farms').select('*').eq('id', farmId).maybeSingle(),
      supabase.from('species').select('*').order('livestock_group'),
      supabase.from('breeds').select('*').order('name'),
      supabase.from('farm_locations').select('*').eq('farm_id', farmId).order('code'),
      supabase.from('housing_units').select('*').eq('farm_id', farmId).order('code'),
      supabase.from('production_cycles').select('*').eq('farm_id', farmId).order('start_date', { ascending: false }),
      supabase.from('animal_groups').select('*').eq('farm_id', farmId).order('entry_date', { ascending: false }),
      supabase.from('animals').select('*').eq('farm_id', farmId).order('animal_code'),
      supabase.from('animal_movements').select('*').eq('farm_id', farmId).order('movement_date', { ascending: false }),
      supabase.from('population_events').select('*').eq('farm_id', farmId).order('event_date', { ascending: false }),
      supabase.from('weight_records').select('*').eq('farm_id', farmId).order('record_date', { ascending: false }),
      supabase.from('feed_materials').select('*').eq('farm_id', farmId).order('code'),
      supabase.from('feed_formulations').select('*').eq('farm_id', farmId).order('code'),
      supabase.from('feed_records').select('*').eq('farm_id', farmId).order('feed_date', { ascending: false }),
      supabase.from('health_records').select('*').eq('farm_id', farmId).order('checkup_date', { ascending: false }),
      supabase.from('treatment_records').select('*').eq('farm_id', farmId).order('treatment_date', { ascending: false }),
      supabase.from('vaccination_records').select('*').eq('farm_id', farmId).order('vaccination_date', { ascending: false }),
      supabase.from('reproduction_records').select('*').eq('farm_id', farmId).order('mating_date', { ascending: false }),
      supabase.from('pregnancy_checks').select('*').eq('farm_id', farmId).order('check_date', { ascending: false }),
      supabase.from('birth_records').select('*').eq('farm_id', farmId).order('birth_date', { ascending: false }),
      supabase.from('weaning_records').select('*').eq('farm_id', farmId).order('weaning_date', { ascending: false }),
      supabase.from('production_records').select('*').eq('farm_id', farmId).order('record_date', { ascending: false }),
      supabase.from('suppliers').select('*').eq('farm_id', farmId).order('name'),
      supabase.from('inventory_items').select('*').eq('farm_id', farmId).order('code'),
      supabase.from('inventory_transactions').select('*').eq('farm_id', farmId).order('transaction_date', { ascending: false }),
      supabase.from('financial_categories').select('*').or(`farm_id.is.null,farm_id.eq.${farmId}`),
      supabase.from('financial_transactions').select('*').eq('farm_id', farmId).order('transaction_date', { ascending: false }),
      supabase.from('production_cost_allocations').select('*').eq('farm_id', farmId).order('allocation_date', { ascending: false }),
      supabase.from('sales_records').select('*').eq('farm_id', farmId).order('sale_date', { ascending: false }),
      supabase.from('tasks').select('*').eq('farm_id', farmId).order('due_date', { ascending: true }),
      supabase.from('notifications').select('*').eq('farm_id', farmId).order('created_at', { ascending: false }),
      supabase.from('farm_members').select('*').eq('farm_id', farmId),
      supabase.from('roles').select('*'),
      supabase.from('audit_logs').select('*').eq('farm_id', farmId).order('created_at', { ascending: false }).limit(100),
      supabase.from('sync_conflicts').select('*').eq('farm_id', farmId).order('detected_at', { ascending: false }),
    ]);

    if (!farmRes.data) {
      throw new Error(
        farmRes.error?.message ?? 'Peternakan tidak ditemukan atau akses ditolak oleh RLS.'
      );
    }

    // Gabungkan profil anggota tanpa PostgREST embed ambigu (farm_members memiliki user_id dan invited_by ke profiles)
    const rawMembers = (membersRes.data ?? []) as Array<Record<string, unknown>>;
    const memberUserIds = Array.from(
      new Set(rawMembers.map((m) => String(m.user_id ?? '')).filter(Boolean))
    );
    const profileMap = new Map<string, { full_name: string; email: string }>();
    if (memberUserIds.length > 0) {
      const { data: profRows } = await supabase
        .from('profiles')
        .select('id, full_name, email')
        .in('id', memberUserIds);
      for (const p of profRows ?? []) {
        profileMap.set(String(p.id), {
          full_name: String(p.full_name ?? ''),
          email: String(p.email ?? ''),
        });
      }
    }
    const enrichedMembers = rawMembers.map((m) => {
      const prof = profileMap.get(String(m.user_id ?? ''));
      return {
        ...m,
        full_name: prof?.full_name ?? 'Anggota',
        email: prof?.email ?? '',
      };
    });

    // Gabungkan komposisi bahan formulasi pakan
    const rawFormulations = (feedFormRes.data ?? []) as Array<Record<string, unknown>>;
    const formIds = rawFormulations.map((f) => String(f.id ?? '')).filter(Boolean);
    const itemsByFormulation = new Map<string, Array<Record<string, unknown>>>();
    if (formIds.length > 0) {
      const { data: formItemRows } = await supabase
        .from('feed_formulation_items')
        .select('*')
        .in('formulation_id', formIds);
      for (const item of (formItemRows ?? []) as Array<Record<string, unknown>>) {
        const fId = String(item.formulation_id);
        const list = itemsByFormulation.get(fId) ?? [];
        list.push(item);
        itemsByFormulation.set(fId, list);
      }
    }
    const formulationsWithItems = rawFormulations.map((f) => ({
      ...f,
      feed_formulation_items: itemsByFormulation.get(String(f.id)) ?? [],
    }));

    return enrichSnapshot({
      farm: farmRes.data as FarmSummary,
      species: (speciesRes.data ?? []) as SpeciesRecord[],
      breeds: (breedsRes.data ?? []) as BreedRecord[],
      locations: (locationsRes.data ?? []) as FarmLocationRecord[],
      housingUnits: (housingRes.data ?? []) as HousingUnitRecord[],
      cycles: cyclesRes.data ?? [],
      groups: (groupsRes.data ?? []) as AnimalGroupRecord[],
      animals: (animalsRes.data ?? []) as AnimalRecord[],
      movements: movementsRes.data ?? [],
      populationEvents: popRes.data ?? [],
      weightRecords: weightRes.data ?? [],
      feedMaterials: feedMatRes.data ?? [],
      feedFormulations: formulationsWithItems,
      feedRecords: feedRecRes.data ?? [],
      healthRecords: healthRes.data ?? [],
      treatmentRecords: treatRes.data ?? [],
      vaccinationRecords: vaccRes.data ?? [],
      reproductionRecords: reproRes.data ?? [],
      pregnancyChecks: pregRes.data ?? [],
      birthRecords: birthRes.data ?? [],
      weaningRecords: weanRes.data ?? [],
      productionRecords: prodRes.data ?? [],
      suppliers: suppRes.data ?? [],
      inventoryItems: invItemRes.data ?? [],
      inventoryTransactions: invTxRes.data ?? [],
      financialCategories: finCatRes.data ?? [],
      financialTransactions: finTxRes.data ?? [],
      costAllocations: costAllocRes.data ?? [],
      salesRecords: salesRes.data ?? [],
      tasks: tasksRes.data ?? [],
      notifications: notifRes.data ?? [],
      members: enrichedMembers,
      roles: rolesRes.data ?? [],
      auditLogs: auditRes.data ?? [],
      syncConflicts: (conflictsRes.data ?? []) as SyncConflictRecord[],
    });
  }

  // Local PostgreSQL (PGlite) with native RLS enforcement
  const pg = await getLocalPg();
  return withRlsUser(pg, userId, async (tx) => {
    const farmRes = await tx.query<FarmSummary>(
      `SELECT id, code, name, owner_name, owner_user_id, address, province, regency_city,
              district, village, contact_phone, area_sqm::float AS area_sqm, is_active, is_demo,
              version, created_at::text, updated_at::text
       FROM public.farms WHERE id = $1`,
      [farmId]
    );
    if (farmRes.rows.length === 0) {
      throw new Error('Peternakan tidak ditemukan atau akses ditolak oleh kebijakan RLS.');
    }

    const q = (sql: string, params?: unknown[]) =>
      tx.query<Record<string, unknown>>(sql, params);

    const [
      species,
      breeds,
      locations,
      housingUnits,
      cycles,
      groups,
      animals,
      movements,
      populationEvents,
      weightRecords,
      feedMaterials,
      feedFormulations,
      formulationItems,
      feedRecords,
      healthRecords,
      treatmentRecords,
      vaccinationRecords,
      reproductionRecords,
      pregnancyChecks,
      birthRecords,
      weaningRecords,
      productionRecords,
      suppliers,
      inventoryItems,
      inventoryTransactions,
      financialCategories,
      financialTransactions,
      costAllocations,
      salesRecords,
      tasks,
      notifications,
      members,
      roles,
      auditLogs,
      syncConflicts,
    ] = await Promise.all([
      tx.query<SpeciesRecord>('SELECT * FROM public.species ORDER BY livestock_group, name'),
      tx.query<BreedRecord>('SELECT * FROM public.breeds ORDER BY name'),
      tx.query<FarmLocationRecord>(
        'SELECT id, farm_id, code, name, location_type, description, area_sqm::float AS area_sqm, is_active, version FROM public.farm_locations WHERE farm_id = $1 ORDER BY code',
        [farmId]
      ),
      tx.query<HousingUnitRecord>(
        'SELECT * FROM public.housing_units WHERE farm_id = $1 ORDER BY code',
        [farmId]
      ),
      q('SELECT t.*, t.start_date::text AS start_date, t.end_date::text AS end_date, t.target_harvest_date::text AS target_harvest_date FROM public.production_cycles t WHERE t.farm_id = $1 ORDER BY t.start_date DESC', [farmId]),
      tx.query<AnimalGroupRecord>(
        `SELECT t.*, t.entry_date::text AS entry_date, t.target_harvest_date::text AS target_harvest_date,
                t.initial_avg_weight_kg::float AS initial_avg_weight_kg,
                t.seed_unit_price::float AS seed_unit_price,
                t.target_harvest_weight_kg::float AS target_harvest_weight_kg,
                t.updated_at::text AS updated_at
         FROM public.animal_groups t WHERE t.farm_id = $1 ORDER BY t.entry_date DESC, t.code`,
        [farmId]
      ),
      tx.query<AnimalRecord>(
        `SELECT t.*, t.birth_date::text AS birth_date, t.entry_date::text AS entry_date,
                t.initial_weight_kg::float AS initial_weight_kg,
                t.current_weight_kg::float AS current_weight_kg,
                t.purchase_price::float AS purchase_price,
                t.updated_at::text AS updated_at
         FROM public.animals t WHERE t.farm_id = $1 ORDER BY t.animal_code`,
        [farmId]
      ),
      q('SELECT t.*, t.movement_date::text AS movement_date FROM public.animal_movements t WHERE t.farm_id = $1 ORDER BY t.movement_date DESC', [farmId]),
      q(
        'SELECT t.*, t.event_date::text AS event_date, t.total_weight_kg::float AS total_weight_kg, t.updated_at::text AS updated_at FROM public.population_events t WHERE t.farm_id = $1 ORDER BY t.event_date DESC, t.created_at DESC',
        [farmId]
      ),
      q(
        `SELECT t.*, t.record_date::text AS record_date, t.weight_kg::float AS weight_kg,
                t.min_weight_kg::float AS min_weight_kg, t.max_weight_kg::float AS max_weight_kg,
                t.height_cm::float AS height_cm, t.body_condition_score::float AS body_condition_score,
                t.updated_at::text AS updated_at
         FROM public.weight_records t WHERE t.farm_id = $1 ORDER BY t.record_date DESC, t.created_at DESC`,
        [farmId]
      ),
      q(
        `SELECT t.*, t.dry_matter_pct::float AS dry_matter_pct, t.energy_kcal_per_kg::float AS energy_kcal_per_kg,
                t.tdn_pct::float AS tdn_pct, t.crude_protein_pct::float AS crude_protein_pct,
                t.crude_fiber_pct::float AS crude_fiber_pct, t.crude_fat_pct::float AS crude_fat_pct,
                t.calcium_pct::float AS calcium_pct, t.phosphorus_pct::float AS phosphorus_pct,
                t.unit_price::float AS unit_price
         FROM public.feed_materials t WHERE t.farm_id = $1 ORDER BY t.code`,
        [farmId]
      ),
      q(
        'SELECT t.*, t.batch_size_kg::float AS batch_size_kg, t.target_energy_kcal::float AS target_energy_kcal, t.target_tdn_pct::float AS target_tdn_pct, t.target_protein_pct::float AS target_protein_pct, t.target_max_fiber_pct::float AS target_max_fiber_pct FROM public.feed_formulations t WHERE t.farm_id = $1 ORDER BY t.code',
        [farmId]
      ),
      q(
        `SELECT ffi.id, ffi.formulation_id, ffi.feed_material_id,
                ffi.percentage::float AS percentage, ffi.quantity_kg::float AS quantity_kg
         FROM public.feed_formulation_items ffi
         JOIN public.feed_formulations ff ON ff.id = ffi.formulation_id
         WHERE ff.farm_id = $1`,
        [farmId]
      ),
      q(
        `SELECT t.*, t.feed_date::text AS feed_date, t.quantity_offered_kg::float AS quantity_offered_kg,
                t.quantity_leftover_kg::float AS quantity_leftover_kg,
                t.quantity_consumed_kg::float AS quantity_consumed_kg,
                t.water_consumed_liters::float AS water_consumed_liters,
                t.unit_cost::float AS unit_cost, t.total_cost::float AS total_cost,
                t.updated_at::text AS updated_at
         FROM public.feed_records t WHERE t.farm_id = $1 ORDER BY t.feed_date DESC, t.created_at DESC`,
        [farmId]
      ),
      q(
        'SELECT t.*, t.checkup_date::text AS checkup_date, t.follow_up_date::text AS follow_up_date, t.updated_at::text AS updated_at FROM public.health_records t WHERE t.farm_id = $1 ORDER BY t.checkup_date DESC',
        [farmId]
      ),
      q(
        'SELECT t.*, t.treatment_date::text AS treatment_date, t.safe_consumption_date::text AS safe_consumption_date, t.cost::float AS cost FROM public.treatment_records t WHERE t.farm_id = $1 ORDER BY t.treatment_date DESC',
        [farmId]
      ),
      q(
        'SELECT t.*, t.vaccination_date::text AS vaccination_date, t.next_schedule_date::text AS next_schedule_date, t.cost::float AS cost FROM public.vaccination_records t WHERE t.farm_id = $1 ORDER BY t.vaccination_date DESC',
        [farmId]
      ),
      q(
        'SELECT t.*, t.estrus_date::text AS estrus_date, t.mating_date::text AS mating_date, t.expected_birth_date::text AS expected_birth_date FROM public.reproduction_records t WHERE t.farm_id = $1 ORDER BY t.mating_date DESC',
        [farmId]
      ),
      q(
        'SELECT t.*, t.check_date::text AS check_date FROM public.pregnancy_checks t WHERE t.farm_id = $1 ORDER BY t.check_date DESC',
        [farmId]
      ),
      q(
        'SELECT t.*, t.birth_date::text AS birth_date, t.target_weaning_date::text AS target_weaning_date, t.avg_birth_weight_kg::float AS avg_birth_weight_kg FROM public.birth_records t WHERE t.farm_id = $1 ORDER BY t.birth_date DESC',
        [farmId]
      ),
      q(
        'SELECT t.*, t.weaning_date::text AS weaning_date, t.avg_weaning_weight_kg::float AS avg_weaning_weight_kg, t.total_weaning_weight_kg::float AS total_weaning_weight_kg FROM public.weaning_records t WHERE t.farm_id = $1 ORDER BY t.weaning_date DESC',
        [farmId]
      ),
      q(
        `SELECT t.*, t.record_date::text AS record_date, t.eggs_weight_kg::float AS eggs_weight_kg,
                t.milk_morning_liters::float AS milk_morning_liters,
                t.milk_noon_liters::float AS milk_noon_liters,
                t.milk_evening_liters::float AS milk_evening_liters,
                t.total_quantity::float AS total_quantity,
                t.marketable_quantity::float AS marketable_quantity,
                t.updated_at::text AS updated_at
         FROM public.production_records t WHERE t.farm_id = $1 ORDER BY t.record_date DESC, t.created_at DESC`,
        [farmId]
      ),
      q('SELECT * FROM public.suppliers WHERE farm_id = $1 ORDER BY name', [farmId]),
      q(
        `SELECT t.*, t.min_stock::float AS min_stock, t.current_stock::float AS current_stock,
                t.weighted_avg_cost::float AS weighted_avg_cost, t.nearest_expiry_date::text AS nearest_expiry_date
         FROM public.inventory_items t WHERE t.farm_id = $1 ORDER BY t.code`,
        [farmId]
      ),
      q(
        `SELECT t.*, t.transaction_date::text AS transaction_date, t.quantity::float AS quantity,
                t.signed_quantity::float AS signed_quantity, t.unit_cost::float AS unit_cost,
                t.total_cost::float AS total_cost, t.balance_after::float AS balance_after,
                t.wac_after::float AS wac_after
         FROM public.inventory_transactions t WHERE t.farm_id = $1 ORDER BY t.transaction_date DESC, t.created_at DESC`,
        [farmId]
      ),
      q(
        'SELECT * FROM public.financial_categories WHERE farm_id IS NULL OR farm_id = $1 ORDER BY flow_type, code',
        [farmId]
      ),
      q(
        'SELECT t.*, t.transaction_date::text AS transaction_date, t.amount::float AS amount FROM public.financial_transactions t WHERE t.farm_id = $1 ORDER BY t.transaction_date DESC, t.created_at DESC',
        [farmId]
      ),
      q(
        'SELECT t.*, t.allocation_date::text AS allocation_date, t.allocated_amount::float AS allocated_amount FROM public.production_cost_allocations t WHERE t.farm_id = $1 ORDER BY t.allocation_date DESC',
        [farmId]
      ),
      q(
        'SELECT t.*, t.sale_date::text AS sale_date, t.quantity::float AS quantity, t.total_live_weight_kg::float AS total_live_weight_kg, t.unit_price::float AS unit_price, t.total_price::float AS total_price FROM public.sales_records t WHERE t.farm_id = $1 ORDER BY t.sale_date DESC',
        [farmId]
      ),
      q(
        'SELECT t.*, t.due_date::text AS due_date, t.completed_at::text AS completed_at, t.updated_at::text AS updated_at FROM public.tasks t WHERE t.farm_id = $1 ORDER BY t.status ASC, t.due_date ASC',
        [farmId]
      ),
      q(
        'SELECT t.*, t.created_at::text AS created_at FROM public.notifications t WHERE t.farm_id = $1 ORDER BY t.created_at DESC',
        [farmId]
      ),
      q(
        `SELECT fm.id, fm.farm_id, fm.user_id, fm.role_code, fm.is_active, fm.joined_at::text AS joined_at,
                p.full_name, p.email, p.phone
         FROM public.farm_members fm
         JOIN public.profiles p ON p.id = fm.user_id
         WHERE fm.farm_id = $1 ORDER BY fm.joined_at ASC`,
        [farmId]
      ),
      q('SELECT * FROM public.roles ORDER BY code'),
      q(
        'SELECT t.*, t.created_at::text AS created_at FROM public.audit_logs t WHERE t.farm_id = $1 ORDER BY t.created_at DESC LIMIT 120',
        [farmId]
      ),
      tx.query<SyncConflictRecord>(
        'SELECT t.*, t.client_timestamp::text AS client_timestamp, t.detected_at::text AS detected_at FROM public.sync_conflicts t WHERE t.farm_id = $1 ORDER BY t.detected_at DESC',
        [farmId]
      ),
    ]);

    const itemsByFormId = new Map<string, Array<Record<string, unknown>>>();
    for (const item of formulationItems.rows) {
      const fId = String(item.formulation_id);
      const list = itemsByFormId.get(fId) ?? [];
      list.push(item);
      itemsByFormId.set(fId, list);
    }

    const formulationsWithItems = feedFormulations.rows.map((f) => ({
      ...f,
      feed_formulation_items: itemsByFormId.get(String(f.id)) ?? [],
    }));

    return enrichSnapshot({
      farm: farmRes.rows[0],
      species: species.rows,
      breeds: breeds.rows,
      locations: locations.rows,
      housingUnits: housingUnits.rows,
      cycles: cycles.rows,
      groups: groups.rows,
      animals: animals.rows,
      movements: movements.rows,
      populationEvents: populationEvents.rows,
      weightRecords: weightRecords.rows,
      feedMaterials: feedMaterials.rows,
      feedFormulations: formulationsWithItems,
      feedRecords: feedRecords.rows,
      healthRecords: healthRecords.rows,
      treatmentRecords: treatmentRecords.rows,
      vaccinationRecords: vaccinationRecords.rows,
      reproductionRecords: reproductionRecords.rows,
      pregnancyChecks: pregnancyChecks.rows,
      birthRecords: birthRecords.rows,
      weaningRecords: weaningRecords.rows,
      productionRecords: productionRecords.rows,
      suppliers: suppliers.rows,
      inventoryItems: inventoryItems.rows,
      inventoryTransactions: inventoryTransactions.rows,
      financialCategories: financialCategories.rows,
      financialTransactions: financialTransactions.rows,
      costAllocations: costAllocations.rows,
      salesRecords: salesRecords.rows,
      tasks: tasks.rows,
      notifications: notifications.rows,
      members: members.rows,
      roles: roles.rows,
      auditLogs: auditLogs.rows,
      syncConflicts: syncConflicts.rows,
    });
  });
}

function enrichSnapshot(raw: WorkspaceSnapshot): WorkspaceSnapshot {
  const speciesMap = new Map(raw.species.map((s) => [s.id, s]));
  const breedMap = new Map(raw.breeds.map((b) => [b.id, b]));
  const locationMap = new Map(raw.locations.map((l) => [l.id, l]));
  const housingMap = new Map(raw.housingUnits.map((h) => [h.id, h]));

  const groups = raw.groups.map((g) => {
    const sp = speciesMap.get(g.species_id);
    const br = g.breed_id ? breedMap.get(g.breed_id) : undefined;
    const hs = g.housing_unit_id ? housingMap.get(g.housing_unit_id) : undefined;
    return {
      ...g,
      species_code: sp?.code,
      species_name: sp?.name ?? 'Spesies',
      livestock_group: sp?.livestock_group,
      breed_name: br?.name ?? null,
      housing_name: hs?.name ?? null,
    };
  });

  const groupMap = new Map(groups.map((g) => [g.id, g]));

  const animals = raw.animals.map((a) => {
    const sp = speciesMap.get(a.species_id);
    const br = a.breed_id ? breedMap.get(a.breed_id) : undefined;
    const hs = a.housing_unit_id ? housingMap.get(a.housing_unit_id) : undefined;
    const gr = a.group_id ? groupMap.get(a.group_id) : undefined;
    return {
      ...a,
      species_code: sp?.code,
      species_name: sp?.name ?? 'Spesies',
      livestock_group: sp?.livestock_group,
      breed_name: br?.name ?? null,
      housing_name: hs?.name ?? null,
      group_name: gr?.name ?? null,
    };
  });

  // Hitung keterisian (occupancy) tiap kandang dari kelompok aktif + individu aktif yang tidak di dalam kelompok
  const occupancyByHousing = new Map<string, number>();
  for (const g of groups) {
    if (g.status === 'active' && g.housing_unit_id) {
      occupancyByHousing.set(
        g.housing_unit_id,
        (occupancyByHousing.get(g.housing_unit_id) ?? 0) + g.current_population
      );
    }
  }
  for (const a of animals) {
    if (a.status === 'active' && !a.group_id && a.housing_unit_id) {
      occupancyByHousing.set(
        a.housing_unit_id,
        (occupancyByHousing.get(a.housing_unit_id) ?? 0) + 1
      );
    }
  }

  const housingUnits = raw.housingUnits.map((h) => {
    const occupied = occupancyByHousing.get(h.id) ?? 0;
    const pct = h.capacity > 0 ? Number(((occupied / h.capacity) * 100).toFixed(1)) : 0;
    return {
      ...h,
      location_name: h.location_id ? locationMap.get(h.location_id)?.name ?? null : null,
      occupied_count: occupied,
      occupancy_pct: pct,
    };
  });

  return {
    ...raw,
    housingUnits,
    groups,
    animals,
  };
}

export type MutationActionName =
  | 'create_farm'
  | 'update_farm'
  | 'create_location'
  | 'create_housing'
  | 'create_animal_group'
  | 'create_animal'
  | 'record_population_event'
  | 'record_animal_movement'
  | 'record_weight'
  | 'create_feed_material'
  | 'create_feed_formulation'
  | 'record_feed'
  | 'record_health'
  | 'record_vaccination'
  | 'record_mating'
  | 'record_pregnancy_check'
  | 'record_birth'
  | 'record_weaning'
  | 'record_egg_production'
  | 'record_milk_production'
  | 'create_inventory_item'
  | 'record_inventory_transaction'
  | 'record_financial_transaction'
  | 'create_task'
  | 'toggle_task_status'
  | 'update_task_versioned'
  | 'update_member_role'
  | 'invite_or_add_member'
  | 'resolve_sync_conflict';

async function insertAudit(
  tx: Transaction,
  params: {
    farmId: string;
    userId: string;
    actorName: string;
    entityType: string;
    entityId: string;
    action: 'create' | 'update' | 'delete' | 'sync' | 'conflict_resolved' | 'role_change';
    beforeData?: unknown;
    afterData?: unknown;
    metadata?: Record<string, unknown>;
  }
) {
  await tx.query(
    `INSERT INTO public.audit_logs
      (farm_id, actor_user_id, actor_name, entity_type, entity_id, action, before_data, after_data, metadata)
     VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8::jsonb, $9::jsonb)`,
    [
      params.farmId,
      params.userId,
      params.actorName,
      params.entityType,
      params.entityId,
      params.action,
      params.beforeData ? JSON.stringify(params.beforeData) : null,
      params.afterData ? JSON.stringify(params.afterData) : null,
      JSON.stringify(params.metadata ?? {}),
    ]
  );
}

/**
 * Mesin mutasi domain terpusat dengan penegakan RBAC server, validasi Zod,
 * pemeriksaan kapasitas kandang, pembaruan ledger populasi & WAC persediaan,
 * deteksi konflik versi untuk sinkronisasi offline, dan pencatatan audit log.
 */
export async function applyDomainMutation(params: {
  userId: string;
  actorName: string;
  farmId: string;
  role: UserRoleCode;
  action: MutationActionName;
  payload: Record<string, unknown>;
  backendMode?: 'supabase_cloud' | 'local_postgres_demo';
}): Promise<{
  ok: boolean;
  status: 'applied' | 'already_applied' | 'conflict';
  id?: string;
  warnings?: string[];
  conflict?: SyncConflictRecord;
}> {
  const useSupabase = params.backendMode
    ? params.backendMode === 'supabase_cloud'
    : isSupabaseConfigured();

  if (useSupabase) {
    const { applySupabaseCloudMutation } = await import('@/lib/db/supabase-mutations');
    return applySupabaseCloudMutation(params);
  }

  const { userId, actorName, farmId, role, action, payload } = params;
  const warnings: string[] = [];

  const pg = await getLocalPg();
  return withRlsUser(pg, userId, async (tx) => {
    switch (action) {
      case 'create_farm': {
        const data = farmSchema.parse(payload);
        const newFarmId = crypto.randomUUID();
        await tx.query(
          `INSERT INTO public.farms
            (id, code, name, owner_name, owner_user_id, address, province, regency_city, district, village, contact_phone, area_sqm, is_active, is_demo, created_by)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, FALSE, $5)`,
          [
            newFarmId,
            data.code.toUpperCase(),
            data.name,
            data.owner_name,
            userId,
            data.address,
            data.province,
            data.regency_city,
            data.district,
            data.village,
            data.contact_phone ?? null,
            data.area_sqm,
            data.is_active,
          ]
        );
        await tx.query(
          `INSERT INTO public.farm_members (farm_id, user_id, role_code, is_active)
           VALUES ($1, $2, 'owner', TRUE)`,
          [newFarmId, userId]
        );
        await insertAudit(tx, {
          farmId: newFarmId,
          userId,
          actorName,
          entityType: 'farms',
          entityId: newFarmId,
          action: 'create',
          afterData: data,
        });
        return { ok: true, status: 'applied', id: newFarmId };
      }

      case 'update_farm': {
        assertPermission(role, 'farm.manage');
        const data = farmSchema.parse(payload);
        await tx.query(
          `UPDATE public.farms
           SET code = $1, name = $2, owner_name = $3, address = $4, province = $5,
               regency_city = $6, district = $7, village = $8, contact_phone = $9,
               area_sqm = $10, is_active = $11
           WHERE id = $12`,
          [
            data.code.toUpperCase(),
            data.name,
            data.owner_name,
            data.address,
            data.province,
            data.regency_city,
            data.district,
            data.village,
            data.contact_phone ?? null,
            data.area_sqm,
            data.is_active,
            farmId,
          ]
        );
        await insertAudit(tx, {
          farmId,
          userId,
          actorName,
          entityType: 'farms',
          entityId: farmId,
          action: 'update',
          afterData: data,
        });
        return { ok: true, status: 'applied', id: farmId };
      }

      case 'create_location': {
        assertPermission(role, 'master.write');
        const data = farmLocationSchema.parse(payload);
        const id = crypto.randomUUID();
        await tx.query(
          `INSERT INTO public.farm_locations
            (id, farm_id, code, name, location_type, description, area_sqm, created_by)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
          [
            id,
            farmId,
            data.code.toUpperCase(),
            data.name,
            data.location_type,
            data.description ?? null,
            data.area_sqm,
            userId,
          ]
        );
        await insertAudit(tx, {
          farmId,
          userId,
          actorName,
          entityType: 'farm_locations',
          entityId: id,
          action: 'create',
          afterData: data,
        });
        return { ok: true, status: 'applied', id };
      }

      case 'create_housing': {
        assertPermission(role, 'master.write');
        const data = housingUnitSchema.parse(payload);
        const id = crypto.randomUUID();
        await tx.query(
          `INSERT INTO public.housing_units
            (id, farm_id, location_id, code, name, housing_type, capacity, status, allowed_livestock_groups, notes, created_by)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
          [
            id,
            farmId,
            data.location_id,
            data.code.toUpperCase(),
            data.name,
            data.housing_type,
            data.capacity,
            data.status,
            data.allowed_livestock_groups,
            data.notes ?? null,
            userId,
          ]
        );
        await insertAudit(tx, {
          farmId,
          userId,
          actorName,
          entityType: 'housing_units',
          entityId: id,
          action: 'create',
          afterData: data,
        });
        return { ok: true, status: 'applied', id };
      }

      case 'create_animal_group': {
        assertPermission(role, 'ops.write');
        const data = animalGroupSchema.parse(payload);

        // Periksa kesesuaian kapasitas & komoditas kandang (Bagian 6)
        if (data.housing_unit_id) {
          const spRes = await tx.query<{ livestock_group: LivestockGroup }>(
            'SELECT livestock_group FROM public.species WHERE id = $1',
            [data.species_id]
          );
          const hRes = await tx.query<{
            capacity: number;
            allowed_livestock_groups: LivestockGroup[];
          }>(
            'SELECT capacity, allowed_livestock_groups FROM public.housing_units WHERE id = $1 AND farm_id = $2',
            [data.housing_unit_id, farmId]
          );
          const occRes = await tx.query<{ total: string }>(
            `SELECT COALESCE(SUM(current_population), 0)::text AS total
             FROM public.animal_groups
             WHERE farm_id = $1 AND housing_unit_id = $2 AND status = 'active'`,
            [farmId, data.housing_unit_id]
          );

          if (spRes.rows[0] && hRes.rows[0]) {
            const check = validateHousingCapacity({
              capacity: hRes.rows[0].capacity,
              currentOccupied: Number(occRes.rows[0]?.total ?? 0),
              incomingCount: data.initial_population,
              allowedLivestockGroups: hRes.rows[0].allowed_livestock_groups,
              targetLivestockGroup: spRes.rows[0].livestock_group,
            });
            if (!check.isAllowedCommodity) {
              throw new Error(check.warnings[0]);
            }
            if (check.exceedsCapacity && !data.allow_capacity_warning) {
              throw new Error(
                `${check.warnings[0]} Centang konfirmasi kapasitas apabila tetap ingin melanjutkan.`
              );
            }
            warnings.push(...check.warnings);
          }
        }

        const id = crypto.randomUUID();
        await tx.query(
          `INSERT INTO public.animal_groups
            (id, farm_id, species_id, breed_id, housing_unit_id, code, name, group_classification,
             origin_source, supplier_name, entry_date, initial_age_days, initial_population,
             current_population, initial_avg_weight_kg, seed_unit_price, target_harvest_date,
             target_harvest_weight_kg, status, notes, created_by)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$13,$14,$15,$16,$17,$18,$19,$20)`,
          [
            id,
            farmId,
            data.species_id,
            data.breed_id,
            data.housing_unit_id,
            data.code.toUpperCase(),
            data.name,
            data.group_classification,
            data.origin_source ?? null,
            data.supplier_name ?? null,
            data.entry_date,
            data.initial_age_days,
            data.initial_population,
            data.initial_avg_weight_kg,
            data.seed_unit_price,
            data.target_harvest_date || null,
            data.target_harvest_weight_kg,
            data.status,
            data.notes ?? null,
            userId,
          ]
        );

        // Catat event populasi awal otomatis untuk penelusuran
        const initWeightTotal =
          data.initial_avg_weight_kg !== null
            ? Number((data.initial_avg_weight_kg * data.initial_population).toFixed(3))
            : null;
        await tx.query(
          `INSERT INTO public.population_events
            (farm_id, group_id, housing_unit_id, event_date, event_type, quantity, total_weight_kg, cause_or_reason, recorded_by)
           VALUES ($1, $2, $3, $4, 'initial', $5, $6, 'Populasi awal masuk kandang', $7)`,
          [
            farmId,
            id,
            data.housing_unit_id,
            data.entry_date,
            data.initial_population,
            initWeightTotal,
            userId,
          ]
        );

        await insertAudit(tx, {
          farmId,
          userId,
          actorName,
          entityType: 'animal_groups',
          entityId: id,
          action: 'create',
          afterData: data,
        });
        return { ok: true, status: 'applied', id, warnings };
      }

      case 'create_animal': {
        assertPermission(role, 'ops.write');
        const data = animalSchema.parse(payload);

        if (data.housing_unit_id) {
          const spRes = await tx.query<{ livestock_group: LivestockGroup }>(
            'SELECT livestock_group FROM public.species WHERE id = $1',
            [data.species_id]
          );
          const hRes = await tx.query<{
            capacity: number;
            allowed_livestock_groups: LivestockGroup[];
          }>(
            'SELECT capacity, allowed_livestock_groups FROM public.housing_units WHERE id = $1 AND farm_id = $2',
            [data.housing_unit_id, farmId]
          );
          const occRes = await tx.query<{ total: string }>(
            `SELECT COUNT(*)::text AS total
             FROM public.animals
             WHERE farm_id = $1 AND housing_unit_id = $2 AND status = 'active' AND group_id IS NULL`,
            [farmId, data.housing_unit_id]
          );
          if (spRes.rows[0] && hRes.rows[0]) {
            const check = validateHousingCapacity({
              capacity: hRes.rows[0].capacity,
              currentOccupied: Number(occRes.rows[0]?.total ?? 0),
              incomingCount: 1,
              allowedLivestockGroups: hRes.rows[0].allowed_livestock_groups,
              targetLivestockGroup: spRes.rows[0].livestock_group,
            });
            if (!check.isAllowedCommodity) {
              throw new Error(check.warnings[0]);
            }
            if (check.exceedsCapacity && !data.allow_capacity_warning) {
              throw new Error(
                `${check.warnings[0]} Centang konfirmasi kapasitas apabila tetap ingin melanjutkan.`
              );
            }
            warnings.push(...check.warnings);
          }
        }

        const id = crypto.randomUUID();
        await tx.query(
          `INSERT INTO public.animals
            (id, farm_id, species_id, breed_id, group_id, housing_unit_id, animal_code, ear_tag, name,
             sex, birth_date, entry_date, origin_type, origin_source, initial_weight_kg, current_weight_kg,
             color_markings, dam_code, sire_code, production_stage, purchase_price, notes, created_by)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$15,$16,$17,$18,$19,$20,$21,$22)`,
          [
            id,
            farmId,
            data.species_id,
            data.breed_id,
            data.group_id,
            data.housing_unit_id,
            data.animal_code.toUpperCase(),
            data.ear_tag || null,
            data.name || null,
            data.sex,
            data.birth_date || null,
            data.entry_date,
            data.origin_type,
            data.origin_source || null,
            data.initial_weight_kg,
            data.color_markings || null,
            data.dam_code || null,
            data.sire_code || null,
            data.production_stage,
            data.purchase_price,
            data.notes || null,
            userId,
          ]
        );

        await insertAudit(tx, {
          farmId,
          userId,
          actorName,
          entityType: 'animals',
          entityId: id,
          action: 'create',
          afterData: data,
        });
        return { ok: true, status: 'applied', id, warnings };
      }

      case 'record_population_event': {
        assertPermission(role, 'ops.write');
        const data = populationEventSchema.parse(payload);

        if (data.idempotency_key) {
          const dup = await tx.query<{ id: string }>(
            'SELECT id FROM public.population_events WHERE idempotency_key = $1',
            [data.idempotency_key]
          );
          if (dup.rows.length > 0) {
            return { ok: true, status: 'already_applied', id: dup.rows[0].id };
          }
        }

        const sign = ['addition', 'birth', 'transfer_in'].includes(data.event_type) ? 1 : -1;

        if (data.group_id) {
          const gRes = await tx.query<{ current_population: number; housing_unit_id: string | null }>(
            'SELECT current_population, housing_unit_id FROM public.animal_groups WHERE id = $1 AND farm_id = $2',
            [data.group_id, farmId]
          );
          if (gRes.rows.length === 0) throw new Error('Kelompok ternak tidak ditemukan.');
          const nextPop = gRes.rows[0].current_population + sign * data.quantity;
          if (nextPop < 0) {
            throw new Error(
              `Populasi tidak mencukupi: pengurangan ${data.quantity} ekor melebihi populasi aktif (${gRes.rows[0].current_population} ekor).`
            );
          }
          await tx.query(
            'UPDATE public.animal_groups SET current_population = $1 WHERE id = $2',
            [nextPop, data.group_id]
          );
        } else if (data.animal_id) {
          const statusMap: Record<string, string> = {
            mortality: 'deceased',
            cull: 'culled',
            sale: 'sold',
            transfer_out: 'transferred_out',
          };
          const nextStatus = statusMap[data.event_type] ?? 'active';
          await tx.query('UPDATE public.animals SET status = $1 WHERE id = $2 AND farm_id = $3', [
            nextStatus,
            data.animal_id,
            farmId,
          ]);
        }

        const id = crypto.randomUUID();
        await tx.query(
          `INSERT INTO public.population_events
            (id, farm_id, group_id, animal_id, housing_unit_id, event_date, event_type, quantity, total_weight_kg, cause_or_reason, notes, idempotency_key, recorded_by)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`,
          [
            id,
            farmId,
            data.group_id,
            data.animal_id,
            data.housing_unit_id,
            data.event_date,
            data.event_type,
            data.quantity,
            data.total_weight_kg,
            data.cause_or_reason,
            data.notes ?? null,
            data.idempotency_key ?? null,
            userId,
          ]
        );

        await insertAudit(tx, {
          farmId,
          userId,
          actorName,
          entityType: 'population_events',
          entityId: id,
          action: 'create',
          afterData: data,
        });
        return { ok: true, status: 'applied', id };
      }

      case 'record_animal_movement': {
        assertPermission(role, 'ops.write');
        const data = animalMovementSchema.parse(payload);
        const id = crypto.randomUUID();

        if (data.group_id) {
          await tx.query(
            'UPDATE public.animal_groups SET housing_unit_id = $1 WHERE id = $2 AND farm_id = $3',
            [data.to_housing_unit_id, data.group_id, farmId]
          );
        } else if (data.animal_id) {
          await tx.query(
            'UPDATE public.animals SET housing_unit_id = $1 WHERE id = $2 AND farm_id = $3',
            [data.to_housing_unit_id, data.animal_id, farmId]
          );
        }

        await tx.query(
          `INSERT INTO public.animal_movements
            (id, farm_id, animal_id, group_id, from_housing_unit_id, to_housing_unit_id, movement_date, quantity, reason, recorded_by)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
          [
            id,
            farmId,
            data.animal_id,
            data.group_id,
            data.from_housing_unit_id,
            data.to_housing_unit_id,
            data.movement_date,
            data.quantity,
            data.reason,
            userId,
          ]
        );

        await insertAudit(tx, {
          farmId,
          userId,
          actorName,
          entityType: 'animal_movements',
          entityId: id,
          action: 'create',
          afterData: data,
        });
        return { ok: true, status: 'applied', id };
      }

      case 'record_weight': {
        assertPermission(role, 'ops.write');
        const data = weightRecordSchema.parse(payload);

        if (data.idempotency_key) {
          const dup = await tx.query<{ id: string }>(
            'SELECT id FROM public.weight_records WHERE idempotency_key = $1',
            [data.idempotency_key]
          );
          if (dup.rows.length > 0) {
            return { ok: true, status: 'already_applied', id: dup.rows[0].id };
          }
        }

        const id = crypto.randomUUID();
        await tx.query(
          `INSERT INTO public.weight_records
            (id, farm_id, animal_id, group_id, record_date, measurement_mode, age_days, sample_size,
             weight_kg, min_weight_kg, max_weight_kg, height_cm, body_condition_score,
             weighing_method, recorded_by_name, notes, idempotency_key, created_by)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18)`,
          [
            id,
            farmId,
            data.animal_id,
            data.group_id,
            data.record_date,
            data.measurement_mode,
            data.age_days,
            data.sample_size,
            data.weight_kg,
            data.min_weight_kg,
            data.max_weight_kg,
            data.height_cm,
            data.body_condition_score,
            data.weighing_method ?? null,
            data.recorded_by_name,
            data.notes ?? null,
            data.idempotency_key ?? null,
            userId,
          ]
        );

        if (data.animal_id && data.measurement_mode === 'individual') {
          await tx.query(
            'UPDATE public.animals SET current_weight_kg = $1 WHERE id = $2 AND farm_id = $3',
            [data.weight_kg, data.animal_id, farmId]
          );
        }

        await insertAudit(tx, {
          farmId,
          userId,
          actorName,
          entityType: 'weight_records',
          entityId: id,
          action: 'create',
          afterData: data,
        });
        return { ok: true, status: 'applied', id };
      }

      case 'create_feed_material': {
        assertPermission(role, 'master.write');
        const data = feedMaterialSchema.parse(payload);
        const id = crypto.randomUUID();
        await tx.query(
          `INSERT INTO public.feed_materials
            (id, farm_id, code, name, category, unit, dry_matter_pct, energy_kcal_per_kg, tdn_pct,
             crude_protein_pct, crude_fiber_pct, crude_fat_pct, unit_price, supplier_name, created_by)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)`,
          [
            id,
            farmId,
            data.code.toUpperCase(),
            data.name,
            data.category,
            data.unit,
            data.dry_matter_pct,
            data.energy_kcal_per_kg,
            data.tdn_pct,
            data.crude_protein_pct,
            data.crude_fiber_pct,
            data.crude_fat_pct,
            data.unit_price,
            data.supplier_name ?? null,
            userId,
          ]
        );
        await insertAudit(tx, {
          farmId,
          userId,
          actorName,
          entityType: 'feed_materials',
          entityId: id,
          action: 'create',
          afterData: data,
        });
        return { ok: true, status: 'applied', id };
      }

      case 'create_feed_formulation': {
        assertPermission(role, 'formulation.write');
        const data = feedFormulationSchema.parse(payload);
        const id = crypto.randomUUID();
        await tx.query(
          `INSERT INTO public.feed_formulations
            (id, farm_id, code, name, target_livestock_group, production_phase, batch_size_kg, notes, created_by)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
          [
            id,
            farmId,
            data.code.toUpperCase(),
            data.name,
            data.target_livestock_group,
            data.production_phase,
            data.batch_size_kg,
            data.notes ?? null,
            userId,
          ]
        );
        for (const item of data.items) {
          const qtyKg = Number(((item.percentage / 100) * data.batch_size_kg).toFixed(3));
          await tx.query(
            `INSERT INTO public.feed_formulation_items
              (formulation_id, feed_material_id, percentage, quantity_kg)
             VALUES ($1, $2, $3, $4)`,
            [id, item.feed_material_id, item.percentage, qtyKg]
          );
        }
        await insertAudit(tx, {
          farmId,
          userId,
          actorName,
          entityType: 'feed_formulations',
          entityId: id,
          action: 'create',
          afterData: data,
        });
        return { ok: true, status: 'applied', id };
      }

      case 'record_feed': {
        assertPermission(role, 'ops.write');
        const data = feedRecordSchema.parse(payload);

        if (data.idempotency_key) {
          const dup = await tx.query<{ id: string }>(
            'SELECT id FROM public.feed_records WHERE idempotency_key = $1',
            [data.idempotency_key]
          );
          if (dup.rows.length > 0) {
            return { ok: true, status: 'already_applied', id: dup.rows[0].id };
          }
        }

        const consumedKg = Number((data.quantity_offered_kg - data.quantity_leftover_kg).toFixed(3));
        let appliedUnitCost = data.unit_cost;
        let invTxId: string | null = null;

        if (data.deduct_inventory && data.inventory_item_id) {
          const invRes = await tx.query<{
            current_stock: string;
            weighted_avg_cost: string;
            min_stock: string;
            name: string;
            unit: string;
          }>(
            'SELECT current_stock, weighted_avg_cost, min_stock, name, unit FROM public.inventory_items WHERE id = $1 AND farm_id = $2',
            [data.inventory_item_id, farmId]
          );
          if (invRes.rows.length > 0) {
            const item = invRes.rows[0];
            const step = computeNextInventoryLedgerStep({
              currentStock: Number(item.current_stock),
              currentWac: Number(item.weighted_avg_cost),
              transactionType: 'out_usage',
              quantity: data.quantity_offered_kg,
            });
            appliedUnitCost = step.appliedUnitCost;
            invTxId = crypto.randomUUID();
            await tx.query(
              `INSERT INTO public.inventory_transactions
                (id, farm_id, inventory_item_id, transaction_date, transaction_type, quantity, signed_quantity,
                 unit_cost, total_cost, balance_after, wac_after, reference_entity_type, notes, created_by)
               VALUES ($1,$2,$3,$4,'out_usage',$5,$6,$7,$8,$9,$10,'feed_record',$11,$12)`,
              [
                invTxId,
                farmId,
                data.inventory_item_id,
                data.feed_date,
                data.quantity_offered_kg,
                step.signedQuantity,
                step.appliedUnitCost,
                step.totalCost,
                step.balanceAfter,
                step.wacAfter,
                `Pemakaian pakan harian: ${data.feed_name}`,
                userId,
              ]
            );
            await tx.query(
              'UPDATE public.inventory_items SET current_stock = $1 WHERE id = $2',
              [step.balanceAfter, data.inventory_item_id]
            );
          }
        }

        const totalCost = Number((data.quantity_offered_kg * appliedUnitCost).toFixed(2));
        const id = crypto.randomUUID();

        await tx.query(
          `INSERT INTO public.feed_records
            (id, farm_id, group_id, animal_id, feed_material_id, inventory_transaction_id, feed_date,
             feed_name, feed_category, quantity_offered_kg, quantity_leftover_kg, quantity_consumed_kg,
             water_consumed_liters, unit_cost, total_cost, notes, idempotency_key, recorded_by)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18)`,
          [
            id,
            farmId,
            data.group_id,
            data.animal_id,
            data.feed_material_id,
            invTxId,
            data.feed_date,
            data.feed_name,
            data.feed_category,
            data.quantity_offered_kg,
            data.quantity_leftover_kg,
            consumedKg,
            data.water_consumed_liters,
            appliedUnitCost,
            totalCost,
            data.notes ?? null,
            data.idempotency_key ?? null,
            userId,
          ]
        );

        await insertAudit(tx, {
          farmId,
          userId,
          actorName,
          entityType: 'feed_records',
          entityId: id,
          action: 'create',
          afterData: { ...data, quantity_consumed_kg: consumedKg, total_cost: totalCost },
        });
        return { ok: true, status: 'applied', id };
      }

      case 'record_health': {
        assertPermission(role, 'health.write');
        const data = healthRecordSchema.parse(payload);

        if (data.idempotency_key) {
          const dup = await tx.query<{ id: string }>(
            'SELECT id FROM public.health_records WHERE idempotency_key = $1',
            [data.idempotency_key]
          );
          if (dup.rows.length > 0) {
            return { ok: true, status: 'already_applied', id: dup.rows[0].id };
          }
        }

        const id = crypto.randomUUID();
        await tx.query(
          `INSERT INTO public.health_records
            (id, farm_id, animal_id, group_id, checkup_date, record_type, affected_count, symptoms,
             tentative_diagnosis, diagnosis_status, action_taken, recovery_status, examiner_name,
             follow_up_date, notes, idempotency_key, created_by)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17)`,
          [
            id,
            farmId,
            data.animal_id,
            data.group_id,
            data.checkup_date,
            data.record_type,
            data.affected_count,
            data.symptoms,
            data.tentative_diagnosis || null,
            data.diagnosis_status,
            data.action_taken || null,
            data.recovery_status,
            data.examiner_name,
            data.follow_up_date || null,
            data.notes || null,
            data.idempotency_key ?? null,
            userId,
          ]
        );

        if (data.medicine_name && data.dosage) {
          let safeDate: string | null = null;
          if (data.withdrawal_period_days > 0) {
            const dt = new Date(`${data.checkup_date}T00:00:00Z`);
            dt.setUTCDate(dt.getUTCDate() + data.withdrawal_period_days);
            safeDate = dt.toISOString().slice(0, 10);
          }
          await tx.query(
            `INSERT INTO public.treatment_records
              (farm_id, health_record_id, animal_id, group_id, treatment_date, medicine_name,
               dosage, withdrawal_period_days, safe_consumption_date, administered_by, cost, created_by)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
            [
              farmId,
              id,
              data.animal_id,
              data.group_id,
              data.checkup_date,
              data.medicine_name,
              data.dosage,
              data.withdrawal_period_days,
              safeDate,
              data.examiner_name,
              data.treatment_cost,
              userId,
            ]
          );
        }

        if (data.follow_up_date) {
          await tx.query(
            `INSERT INTO public.tasks
              (farm_id, task_category, title, description, due_date, priority, animal_id, group_id, created_by)
             VALUES ($1, 'health_checkup', $2, $3, $4, 'high', $5, $6, $7)`,
            [
              farmId,
              `Pemeriksaan Ulang Kesehatan (${data.examiner_name})`,
              data.symptoms,
              data.follow_up_date,
              data.animal_id,
              data.group_id,
              userId,
            ]
          );
        }

        await insertAudit(tx, {
          farmId,
          userId,
          actorName,
          entityType: 'health_records',
          entityId: id,
          action: 'create',
          afterData: data,
        });
        return { ok: true, status: 'applied', id };
      }

      case 'record_vaccination': {
        assertPermission(role, 'health.write');
        const data = vaccinationRecordSchema.parse(payload);
        const id = crypto.randomUUID();
        await tx.query(
          `INSERT INTO public.vaccination_records
            (id, farm_id, animal_id, group_id, vaccination_date, vaccine_name, disease_target,
             batch_number, dosage, method, vaccinated_count, administered_by, next_schedule_date, cost, notes, created_by)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)`,
          [
            id,
            farmId,
            data.animal_id,
            data.group_id,
            data.vaccination_date,
            data.vaccine_name,
            data.disease_target,
            data.batch_number || null,
            data.dosage,
            data.method || null,
            data.vaccinated_count,
            data.administered_by,
            data.next_schedule_date || null,
            data.cost,
            data.notes || null,
            userId,
          ]
        );

        if (data.next_schedule_date) {
          await tx.query(
            `INSERT INTO public.tasks
              (farm_id, task_category, title, description, due_date, priority, animal_id, group_id, created_by)
             VALUES ($1, 'vaccination', $2, $3, $4, 'high', $5, $6, $7)`,
            [
              farmId,
              `Jadwal Vaksinasi Berikutnya: ${data.vaccine_name}`,
              `Target penyakit: ${data.disease_target}`,
              data.next_schedule_date,
              data.animal_id,
              data.group_id,
              userId,
            ]
          );
        }

        await insertAudit(tx, {
          farmId,
          userId,
          actorName,
          entityType: 'vaccination_records',
          entityId: id,
          action: 'create',
          afterData: data,
        });
        return { ok: true, status: 'applied', id };
      }

      case 'record_mating': {
        assertPermission(role, 'reproduction.write');
        const data = reproductionMatingSchema.parse(payload);

        const damRes = await tx.query<{ species_id: string; default_gestation_days: number | null }>(
          `SELECT a.species_id, s.default_gestation_days
           FROM public.animals a
           JOIN public.species s ON s.id = a.species_id
           WHERE a.id = $1 AND a.farm_id = $2`,
          [data.female_animal_id, farmId]
        );
        if (damRes.rows.length === 0) throw new Error('Induk betina tidak ditemukan.');

        let expectedBirth = data.expected_birth_date || null;
        if (!expectedBirth && damRes.rows[0].default_gestation_days) {
          const dt = new Date(`${data.mating_date}T00:00:00Z`);
          dt.setUTCDate(dt.getUTCDate() + damRes.rows[0].default_gestation_days);
          expectedBirth = dt.toISOString().slice(0, 10);
        }

        const id = crypto.randomUUID();
        await tx.query(
          `INSERT INTO public.reproduction_records
            (id, farm_id, species_id, female_animal_id, male_animal_id, sire_straw_or_code, estrus_date,
             mating_date, mating_method, inseminator_name, service_number, expected_birth_date, status, notes, created_by)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,'bred',$13,$14)`,
          [
            id,
            farmId,
            damRes.rows[0].species_id,
            data.female_animal_id,
            data.male_animal_id,
            data.sire_straw_or_code || null,
            data.estrus_date || null,
            data.mating_date,
            data.mating_method,
            data.inseminator_name || null,
            data.service_number,
            expectedBirth,
            data.notes || null,
            userId,
          ]
        );

        await insertAudit(tx, {
          farmId,
          userId,
          actorName,
          entityType: 'reproduction_records',
          entityId: id,
          action: 'create',
          afterData: data,
        });
        return { ok: true, status: 'applied', id };
      }

      case 'record_pregnancy_check': {
        assertPermission(role, 'reproduction.write');
        const data = pregnancyCheckSchema.parse(payload);
        const repRes = await tx.query<{ female_animal_id: string }>(
          'SELECT female_animal_id FROM public.reproduction_records WHERE id = $1 AND farm_id = $2',
          [data.reproduction_record_id, farmId]
        );
        if (repRes.rows.length === 0) throw new Error('Catatan perkawinan tidak ditemukan.');

        const id = crypto.randomUUID();
        await tx.query(
          `INSERT INTO public.pregnancy_checks
            (id, farm_id, reproduction_record_id, female_animal_id, check_date, method, result,
             estimated_gestation_days, examiner_name, notes, created_by)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
          [
            id,
            farmId,
            data.reproduction_record_id,
            repRes.rows[0].female_animal_id,
            data.check_date,
            data.method,
            data.result,
            data.estimated_gestation_days,
            data.examiner_name,
            data.notes || null,
            userId,
          ]
        );

        const nextStatus =
          data.result === 'positive'
            ? 'pregnant'
            : data.result === 'negative'
              ? 'not_pregnant'
              : 'bred';
        await tx.query('UPDATE public.reproduction_records SET status = $1 WHERE id = $2', [
          nextStatus,
          data.reproduction_record_id,
        ]);

        return { ok: true, status: 'applied', id };
      }

      case 'record_birth': {
        assertPermission(role, 'reproduction.write');
        const data = birthRecordSchema.parse(payload);
        const totalBorn = data.born_alive + data.stillborn;
        const id = crypto.randomUUID();

        await tx.query(
          `INSERT INTO public.birth_records
            (id, farm_id, reproduction_record_id, female_animal_id, male_animal_id, birth_date,
             total_born, born_alive, stillborn, dam_condition, offspring_condition,
             avg_birth_weight_kg, target_weaning_date, notes, created_by)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)`,
          [
            id,
            farmId,
            data.reproduction_record_id,
            data.female_animal_id,
            data.male_animal_id,
            data.birth_date,
            totalBorn,
            data.born_alive,
            data.stillborn,
            data.dam_condition,
            data.offspring_condition || null,
            data.avg_birth_weight_kg,
            data.target_weaning_date || null,
            data.notes || null,
            userId,
          ]
        );

        if (data.reproduction_record_id) {
          await tx.query(
            "UPDATE public.reproduction_records SET status = 'birthed' WHERE id = $1 AND farm_id = $2",
            [data.reproduction_record_id, farmId]
          );
        }

        return { ok: true, status: 'applied', id };
      }

      case 'record_weaning': {
        assertPermission(role, 'reproduction.write');
        const data = weaningRecordSchema.parse(payload);
        const bRes = await tx.query<{ female_animal_id: string }>(
          'SELECT female_animal_id FROM public.birth_records WHERE id = $1 AND farm_id = $2',
          [data.birth_record_id, farmId]
        );
        if (bRes.rows.length === 0) throw new Error('Riwayat kelahiran tidak ditemukan.');

        const totalWeight =
          data.avg_weaning_weight_kg !== null
            ? Number((data.avg_weaning_weight_kg * data.weaned_count).toFixed(3))
            : null;
        const id = crypto.randomUUID();
        await tx.query(
          `INSERT INTO public.weaning_records
            (id, farm_id, birth_record_id, female_animal_id, weaning_date, weaned_count,
             pre_weaning_mortality, avg_weaning_weight_kg, total_weaning_weight_kg, destination_group_id, notes, created_by)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
          [
            id,
            farmId,
            data.birth_record_id,
            bRes.rows[0].female_animal_id,
            data.weaning_date,
            data.weaned_count,
            data.pre_weaning_mortality,
            data.avg_weaning_weight_kg,
            totalWeight,
            data.destination_group_id,
            data.notes || null,
            userId,
          ]
        );

        if (data.destination_group_id && data.weaned_count > 0) {
          await tx.query(
            'UPDATE public.animal_groups SET current_population = current_population + $1 WHERE id = $2 AND farm_id = $3',
            [data.weaned_count, data.destination_group_id, farmId]
          );
          await tx.query(
            `INSERT INTO public.population_events
              (farm_id, group_id, event_date, event_type, quantity, total_weight_kg, cause_or_reason, recorded_by)
             VALUES ($1, $2, $3, 'transfer_in', $4, $5, 'Masuk dari penyapihan kelahiran internal', $6)`,
            [
              farmId,
              data.destination_group_id,
              data.weaning_date,
              data.weaned_count,
              totalWeight,
              userId,
            ]
          );
        }

        return { ok: true, status: 'applied', id };
      }

      case 'record_egg_production': {
        assertPermission(role, 'ops.write');
        const data = eggProductionSchema.parse(payload);

        if (data.idempotency_key) {
          const dup = await tx.query<{ id: string }>(
            'SELECT id FROM public.production_records WHERE idempotency_key = $1',
            [data.idempotency_key]
          );
          if (dup.rows.length > 0) {
            return { ok: true, status: 'already_applied', id: dup.rows[0].id };
          }
        }

        const eggsTotal =
          data.eggs_normal + data.eggs_cracked + data.eggs_abnormal + data.eggs_culled;
        const marketable = data.eggs_normal;
        const id = crypto.randomUUID();

        await tx.query(
          `INSERT INTO public.production_records
            (id, farm_id, production_category, group_id, record_date, output_unit, live_hen_population,
             eggs_total, eggs_normal, eggs_cracked, eggs_abnormal, eggs_culled, eggs_weight_kg,
             eggs_sold, total_quantity, marketable_quantity, notes, idempotency_key, created_by)
           VALUES ($1,$2,'eggs',$3,$4,'butir',$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17)`,
          [
            id,
            farmId,
            data.group_id,
            data.record_date,
            data.live_hen_population,
            eggsTotal,
            data.eggs_normal,
            data.eggs_cracked,
            data.eggs_abnormal,
            data.eggs_culled,
            data.eggs_weight_kg,
            data.eggs_sold,
            eggsTotal,
            marketable,
            data.notes || null,
            data.idempotency_key ?? null,
            userId,
          ]
        );
        return { ok: true, status: 'applied', id };
      }

      case 'record_milk_production': {
        assertPermission(role, 'ops.write');
        const data = milkProductionSchema.parse(payload);

        if (data.idempotency_key) {
          const dup = await tx.query<{ id: string }>(
            'SELECT id FROM public.production_records WHERE idempotency_key = $1',
            [data.idempotency_key]
          );
          if (dup.rows.length > 0) {
            return { ok: true, status: 'already_applied', id: dup.rows[0].id };
          }
        }

        const totalLiters = Number(
          (data.milk_morning_liters + data.milk_noon_liters + data.milk_evening_liters).toFixed(2)
        );
        if (totalLiters <= 0) {
          throw new Error('Total pemerahan susu (pagi + siang + sore) harus lebih dari 0 liter.');
        }
        const marketable = Math.min(data.marketable_liters, totalLiters);
        const id = crypto.randomUUID();

        await tx.query(
          `INSERT INTO public.production_records
            (id, farm_id, production_category, animal_id, record_date, output_unit, lactation_period,
             milk_morning_liters, milk_noon_liters, milk_evening_liters, milk_quality_grade,
             total_quantity, marketable_quantity, notes, idempotency_key, created_by)
           VALUES ($1,$2,'milk',$3,$4,'liter',$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)`,
          [
            id,
            farmId,
            data.animal_id,
            data.record_date,
            data.lactation_period,
            data.milk_morning_liters,
            data.milk_noon_liters,
            data.milk_evening_liters,
            data.milk_quality_grade || null,
            totalLiters,
            marketable,
            data.notes || null,
            data.idempotency_key ?? null,
            userId,
          ]
        );
        return { ok: true, status: 'applied', id };
      }

      case 'create_inventory_item': {
        assertPermission(role, 'inventory.write');
        const data = inventoryItemSchema.parse(payload);
        const id = crypto.randomUUID();

        await tx.query(
          `INSERT INTO public.inventory_items
            (id, farm_id, code, name, item_category, unit, min_stock, current_stock, weighted_avg_cost, nearest_expiry_date, created_by)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
          [
            id,
            farmId,
            data.code.toUpperCase(),
            data.name,
            data.item_category,
            data.unit,
            data.min_stock,
            data.initial_stock,
            data.initial_unit_cost,
            data.nearest_expiry_date || null,
            userId,
          ]
        );

        if (data.initial_stock > 0) {
          const totalCost = Number((data.initial_stock * data.initial_unit_cost).toFixed(2));
          await tx.query(
            `INSERT INTO public.inventory_transactions
              (farm_id, inventory_item_id, transaction_date, transaction_type, quantity, signed_quantity,
               unit_cost, total_cost, balance_after, wac_after, notes, created_by)
             VALUES ($1,$2,CURRENT_DATE,'initial_stock',$3,$3,$4,$5,$3,$4,'Saldo awal persediaan',$6)`,
            [farmId, id, data.initial_stock, data.initial_unit_cost, totalCost, userId]
          );
        }

        await insertAudit(tx, {
          farmId,
          userId,
          actorName,
          entityType: 'inventory_items',
          entityId: id,
          action: 'create',
          afterData: data,
        });
        return { ok: true, status: 'applied', id };
      }

      case 'record_inventory_transaction': {
        assertPermission(role, 'ops.write');
        const data = inventoryTransactionSchema.parse(payload);

        const itemRes = await tx.query<{
          name: string;
          unit: string;
          current_stock: string;
          weighted_avg_cost: string;
          min_stock: string;
        }>(
          'SELECT name, unit, current_stock, weighted_avg_cost, min_stock FROM public.inventory_items WHERE id = $1 AND farm_id = $2',
          [data.inventory_item_id, farmId]
        );
        if (itemRes.rows.length === 0) throw new Error('Item persediaan tidak ditemukan.');
        const item = itemRes.rows[0];

        const step = computeNextInventoryLedgerStep({
          currentStock: Number(item.current_stock),
          currentWac: Number(item.weighted_avg_cost),
          transactionType: data.transaction_type,
          quantity: data.quantity,
          unitCost: data.unit_cost,
        });

        const id = crypto.randomUUID();
        await tx.query(
          `INSERT INTO public.inventory_transactions
            (id, farm_id, inventory_item_id, transaction_date, transaction_type, quantity, signed_quantity,
             unit_cost, total_cost, balance_after, wac_after, notes, created_by)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`,
          [
            id,
            farmId,
            data.inventory_item_id,
            data.transaction_date,
            data.transaction_type,
            data.quantity,
            step.signedQuantity,
            step.appliedUnitCost,
            step.totalCost,
            step.balanceAfter,
            step.wacAfter,
            data.notes,
            userId,
          ]
        );

        // Hanya izinkan pembaruan inventory_items jika role memiliki inventory.write atau gunakan nilai ledger
        if (['owner', 'administrator', 'manager'].includes(role)) {
          await tx.query(
            'UPDATE public.inventory_items SET current_stock = $1, weighted_avg_cost = $2 WHERE id = $3',
            [step.balanceAfter, step.wacAfter, data.inventory_item_id]
          );

          // Jika pemakaian stok dialokasikan langsung ke batch/kelompok -> buat alokasi HPP berbasis WAC!
          if (
            data.transaction_type === 'out_usage' &&
            data.allocate_to_group_id &&
            data.target_output_type
          ) {
            await tx.query(
              `INSERT INTO public.production_cost_allocations
                (farm_id, allocation_date, source_type, inventory_transaction_id, cost_behavior, cost_traceability,
                 target_output_type, group_id, allocated_amount, notes, created_by)
               VALUES ($1,$2,'inventory_usage',$3,'variable','direct',$4,$5,$6,$7,$8)`,
              [
                farmId,
                data.transaction_date,
                id,
                data.target_output_type,
                data.allocate_to_group_id,
                step.totalCost,
                `Alokasi pemakaian stok ${item.name} (${data.quantity} ${item.unit})`,
                userId,
              ]
            );
          }
        }

        if (step.balanceAfter < Number(item.min_stock)) {
          warnings.push(
            `Perhatian: Stok ${item.name} (${step.balanceAfter} ${item.unit}) berada di bawah batas minimum (${item.min_stock} ${item.unit}).`
          );
          await tx.query(
            `INSERT INTO public.notifications (farm_id, severity, category, title, message, action_url)
             VALUES ($1, 'warning', 'inventory', $2, $3, '/inventory')`,
            [
              farmId,
              `Stok ${item.name} di Bawah Minimum`,
              `Saldo stok saat ini ${step.balanceAfter} ${item.unit} (batas minimum: ${item.min_stock} ${item.unit}).`,
            ]
          );
        }

        await insertAudit(tx, {
          farmId,
          userId,
          actorName,
          entityType: 'inventory_transactions',
          entityId: id,
          action: 'create',
          afterData: { ...data, ...step },
        });
        return { ok: true, status: 'applied', id, warnings };
      }

      case 'record_financial_transaction': {
        assertPermission(role, 'finance.write');
        const data = financialTransactionSchema.parse(payload);

        const catRes = await tx.query<{
          code: string;
          cost_behavior: 'fixed' | 'variable' | null;
          cost_traceability: 'direct' | 'indirect' | null;
          is_inventory_purchase: boolean;
        }>('SELECT code, cost_behavior, cost_traceability, is_inventory_purchase FROM public.financial_categories WHERE id = $1', [
          data.category_id,
        ]);
        if (catRes.rows.length === 0) throw new Error('Kategori keuangan tidak ditemukan.');
        const cat = catRes.rows[0];

        const txCode = `TRX-${data.transaction_date.replace(/-/g, '')}-${crypto
          .randomBytes(2)
          .toString('hex')
          .toUpperCase()}`;
        const id = crypto.randomUUID();

        await tx.query(
          `INSERT INTO public.financial_transactions
            (id, farm_id, category_id, transaction_code, transaction_date, flow_type, amount,
             payment_method, counterparty, group_id, animal_id, description, created_by)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`,
          [
            id,
            farmId,
            data.category_id,
            txCode,
            data.transaction_date,
            data.flow_type,
            data.amount,
            data.payment_method,
            data.counterparty || null,
            data.group_id,
            data.animal_id,
            data.description,
            userId,
          ]
        );

        // Pencegahan Hitung Ganda HPP (Bagian 11):
        // Pembelian stok persediaan (cat.is_inventory_purchase === true) TIDAK dialokasikan langsung ke HPP saat pembelian!
        if (data.flow_type === 'expense' && data.allocate_to_hpp) {
          if (cat.is_inventory_purchase) {
            warnings.push(
              'Transaksi ini adalah pembelian stok persediaan. Untuk mencegah hitung ganda HPP, biaya produksi akan dialokasikan saat stok dipakai melalui Mutasi Stok / Pakan.'
            );
          } else if (data.target_output_type) {
            const sourceType =
              cat.code === 'exp_seed_purchase'
                ? 'seed_acquisition'
                : cat.cost_traceability === 'direct'
                  ? 'direct_expense'
                  : 'overhead_allocation';
            await tx.query(
              `INSERT INTO public.production_cost_allocations
                (farm_id, allocation_date, source_type, financial_transaction_id, cost_behavior,
                 cost_traceability, target_output_type, group_id, animal_id, allocated_amount, notes, created_by)
               VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
              [
                farmId,
                data.transaction_date,
                sourceType,
                id,
                cat.cost_behavior ?? 'variable',
                cat.cost_traceability ?? 'direct',
                data.target_output_type,
                data.group_id,
                data.animal_id,
                data.amount,
                data.description,
                userId,
              ]
            );
          }
        }

        await insertAudit(tx, {
          farmId,
          userId,
          actorName,
          entityType: 'financial_transactions',
          entityId: id,
          action: 'create',
          afterData: data,
        });
        return { ok: true, status: 'applied', id, warnings };
      }

      case 'create_task': {
        assertPermission(role, 'ops.write');
        const data = taskSchema.parse(payload);
        const id = crypto.randomUUID();
        await tx.query(
          `INSERT INTO public.tasks
            (id, farm_id, task_category, title, description, due_date, priority, group_id, animal_id, created_by)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
          [
            id,
            farmId,
            data.task_category,
            data.title,
            data.description || null,
            data.due_date,
            data.priority,
            data.group_id,
            data.animal_id,
            userId,
          ]
        );
        return { ok: true, status: 'applied', id };
      }

      case 'toggle_task_status': {
        assertPermission(role, 'ops.write');
        const taskId = String(payload.id ?? '');
        const nextStatus = payload.status === 'completed' ? 'completed' : 'pending';
        await tx.query(
          `UPDATE public.tasks
           SET status = $1, completed_at = CASE WHEN $1 = 'completed' THEN NOW() ELSE NULL END
           WHERE id = $2 AND farm_id = $3`,
          [nextStatus, taskId, farmId]
        );
        return { ok: true, status: 'applied', id: taskId };
      }

      case 'update_task_versioned': {
        // Operasi pembaruan ber-versi untuk mendukung deteksi konflik offline (Bagian 16 — dilarang silent last-write-wins!)
        assertPermission(role, 'ops.write');
        const taskId = String(payload.id ?? '');
        const baseVersion = Number(payload.base_version ?? 0);
        const mutationId = String(payload.mutation_id ?? crypto.randomUUID());
        const idempotencyKey = String(payload.idempotency_key ?? mutationId);
        const clientTimestamp = String(payload.client_timestamp ?? new Date().toISOString());

        const existingRes = await tx.query<Record<string, unknown>>(
          'SELECT id, title, description, status, priority, due_date::text, version FROM public.tasks WHERE id = $1 AND farm_id = $2',
          [taskId, farmId]
        );
        if (existingRes.rows.length === 0) {
          throw new Error('Jadwal kegiatan tidak ditemukan di server.');
        }

        const currentRow = existingRes.rows[0];
        const serverVersion = Number(currentRow.version ?? 1);

        if (baseVersion > 0 && baseVersion !== serverVersion) {
          const conflictId = crypto.randomUUID();
          await tx.query(
            `INSERT INTO public.sync_conflicts
              (id, farm_id, user_id, mutation_id, idempotency_key, entity_type, entity_id,
               operation_type, client_base_version, server_current_version, client_payload,
               server_snapshot, client_timestamp, resolution_status)
             VALUES ($1,$2,$3,$4,$5,'tasks',$6,'update',$7,$8,$9::jsonb,$10::jsonb,$11,'unresolved')`,
            [
              conflictId,
              farmId,
              userId,
              mutationId,
              idempotencyKey,
              taskId,
              baseVersion,
              serverVersion,
              JSON.stringify(payload),
              JSON.stringify(currentRow),
              clientTimestamp,
            ]
          );

          await insertAudit(tx, {
            farmId,
            userId,
            actorName,
            entityType: 'sync_conflicts',
            entityId: conflictId,
            action: 'sync',
            beforeData: currentRow,
            afterData: payload,
            metadata: { clientBaseVersion: baseVersion, serverVersion },
          });

          return {
            ok: false,
            status: 'conflict',
            conflict: {
              id: conflictId,
              farm_id: farmId,
              user_id: userId,
              mutation_id: mutationId,
              idempotency_key: idempotencyKey,
              entity_type: 'tasks',
              entity_id: taskId,
              operation_type: 'update',
              client_base_version: baseVersion,
              server_current_version: serverVersion,
              client_payload: payload,
              server_snapshot: currentRow,
              client_timestamp: clientTimestamp,
              detected_at: new Date().toISOString(),
              resolution_status: 'unresolved',
              resolution_notes: null,
            },
          };
        }

        const nextTitle = String(payload.title ?? currentRow.title);
        const nextStatus = String(payload.status ?? currentRow.status);
        const nextPriority = String(payload.priority ?? currentRow.priority);

        await tx.query(
          `UPDATE public.tasks
           SET title = $1, status = $2, priority = $3
           WHERE id = $4 AND farm_id = $5`,
          [nextTitle, nextStatus, nextPriority, taskId, farmId]
        );

        await insertAudit(tx, {
          farmId,
          userId,
          actorName,
          entityType: 'tasks',
          entityId: taskId,
          action: 'update',
          beforeData: currentRow,
          afterData: { title: nextTitle, status: nextStatus, priority: nextPriority },
        });
        return { ok: true, status: 'applied', id: taskId };
      }

      case 'resolve_sync_conflict': {
        assertPermission(role, 'ops.write');
        const conflictId = String(payload.conflict_id ?? '');
        const resolution = String(payload.resolution ?? 'kept_server') as
          | 'accepted_client'
          | 'kept_server';
        const notes = String(payload.notes ?? 'Rekonsiliasi manual pengguna');

        const cRes = await tx.query<SyncConflictRecord>(
          'SELECT * FROM public.sync_conflicts WHERE id = $1 AND farm_id = $2',
          [conflictId, farmId]
        );
        if (cRes.rows.length === 0) throw new Error('Data konflik tidak ditemukan.');
        const conflict = cRes.rows[0];

        if (resolution === 'accepted_client' && conflict.entity_type === 'tasks') {
          const cp = conflict.client_payload;
          await tx.query(
            `UPDATE public.tasks
             SET title = COALESCE($1, title),
                 status = COALESCE($2, status),
                 priority = COALESCE($3, priority)
             WHERE id = $4 AND farm_id = $5`,
            [
              cp.title ? String(cp.title) : null,
              cp.status ? String(cp.status) : null,
              cp.priority ? String(cp.priority) : null,
              conflict.entity_id,
              farmId,
            ]
          );
        }

        await tx.query(
          `UPDATE public.sync_conflicts
           SET resolution_status = $1, resolved_by = $2, resolved_at = NOW(), resolution_notes = $3
           WHERE id = $4`,
          [resolution, userId, notes, conflictId]
        );

        await insertAudit(tx, {
          farmId,
          userId,
          actorName,
          entityType: 'sync_conflicts',
          entityId: conflictId,
          action: 'conflict_resolved',
          afterData: { resolution, notes },
        });
        return { ok: true, status: 'applied', id: conflictId };
      }

      case 'update_member_role': {
        assertPermission(role, 'users.manage');
        const memberId = String(payload.member_id ?? '');
        const nextRole = String(payload.role_code ?? '') as UserRoleCode;
        if (nextRole === 'owner' && role !== 'owner') {
          throw new Error('Hanya Owner yang dapat memberikan peran Owner.');
        }
        await tx.query(
          'UPDATE public.farm_members SET role_code = $1 WHERE id = $2 AND farm_id = $3',
          [nextRole, memberId, farmId]
        );
        await insertAudit(tx, {
          farmId,
          userId,
          actorName,
          entityType: 'farm_members',
          entityId: memberId,
          action: 'role_change',
          afterData: { role_code: nextRole },
        });
        return { ok: true, status: 'applied', id: memberId };
      }

      case 'invite_or_add_member': {
        assertPermission(role, 'users.manage');
        const email = String(payload.email ?? '').trim().toLowerCase();
        const roleCode = String(payload.role_code ?? 'operator') as UserRoleCode;
        if (!email.includes('@')) throw new Error('Alamat email tidak valid.');

        const token = crypto.randomBytes(16).toString('hex');
        const id = crypto.randomUUID();
        await tx.query(
          `INSERT INTO public.farm_invitations
            (id, farm_id, email, role_code, token, status, expires_at, invited_by)
           VALUES ($1, $2, $3, $4, $5, 'pending', NOW() + INTERVAL '7 days', $6)`,
          [id, farmId, email, roleCode, token, userId]
        );
        await insertAudit(tx, {
          farmId,
          userId,
          actorName,
          entityType: 'farm_invitations',
          entityId: id,
          action: 'create',
          afterData: { email, role_code: roleCode },
        });
        return { ok: true, status: 'applied', id };
      }

      default:
        throw new Error(`Aksi mutasi "${String(action)}" belum didukung.`);
    }
  });
}
