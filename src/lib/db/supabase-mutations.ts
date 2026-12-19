import crypto from 'node:crypto';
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
import type { MutationActionName } from '@/lib/db/repository';
import type { LivestockGroup, SyncConflictRecord, UserRoleCode } from '@/types/domain';

function assertNoError(error: { message: string } | null, context: string): void {
  if (error) {
    throw new Error(`${context}: ${error.message}`);
  }
}

export async function applySupabaseCloudMutation(params: {
  userId: string;
  actorName: string;
  farmId: string;
  role: UserRoleCode;
  action: MutationActionName;
  payload: Record<string, unknown>;
}): Promise<{
  ok: boolean;
  status: 'applied' | 'already_applied' | 'conflict';
  id?: string;
  warnings?: string[];
  conflict?: SyncConflictRecord;
}> {
  const { userId, actorName, farmId, role, action, payload } = params;
  const warnings: string[] = [];
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    throw new Error('Koneksi Supabase Cloud tidak tersedia.');
  }

  const logAudit = async (audit: {
    targetFarmId?: string;
    entityType: string;
    entityId: string;
    actionType: 'create' | 'update' | 'delete' | 'sync' | 'conflict_resolved' | 'role_change';
    beforeData?: unknown;
    afterData?: unknown;
    metadata?: Record<string, unknown>;
  }) => {
    await supabase.from('audit_logs').insert({
      farm_id: audit.targetFarmId ?? farmId,
      actor_user_id: userId,
      actor_name: actorName,
      entity_type: audit.entityType,
      entity_id: audit.entityId,
      action: audit.actionType,
      before_data: audit.beforeData ?? null,
      after_data: audit.afterData ?? null,
      metadata: audit.metadata ?? {},
    });
  };

  switch (action) {
    case 'create_farm': {
      const data = farmSchema.parse(payload);
      const newFarmId = crypto.randomUUID();

      await supabase.from('profiles').upsert({
        id: userId,
        email: `${userId}@farmtrack.user`,
        full_name: actorName || data.owner_name,
      }, { onConflict: 'id', ignoreDuplicates: true });

      const { error: fErr } = await supabase.from('farms').insert({
        id: newFarmId,
        code: data.code.toUpperCase(),
        name: data.name,
        owner_name: data.owner_name,
        owner_user_id: userId,
        address: data.address,
        province: data.province,
        regency_city: data.regency_city,
        district: data.district,
        village: data.village,
        contact_phone: data.contact_phone ?? null,
        area_sqm: data.area_sqm,
        is_active: data.is_active,
        is_demo: false,
        created_by: userId,
      });
      assertNoError(fErr, 'Gagal membuat unit peternakan');

      const { error: mErr } = await supabase.from('farm_members').insert({
        farm_id: newFarmId,
        user_id: userId,
        role_code: 'owner',
        is_active: true,
      });
      assertNoError(mErr, 'Gagal menautkan keanggotaan Owner');

      await supabase.from('profiles').update({ default_farm_id: newFarmId }).eq('id', userId);
      await logAudit({
        targetFarmId: newFarmId,
        entityType: 'farms',
        entityId: newFarmId,
        actionType: 'create',
        afterData: data,
      });
      return { ok: true, status: 'applied', id: newFarmId };
    }

    case 'update_farm': {
      assertPermission(role, 'farm.manage');
      const data = farmSchema.parse(payload);
      const { error } = await supabase
        .from('farms')
        .update({
          code: data.code.toUpperCase(),
          name: data.name,
          owner_name: data.owner_name,
          address: data.address,
          province: data.province,
          regency_city: data.regency_city,
          district: data.district,
          village: data.village,
          contact_phone: data.contact_phone ?? null,
          area_sqm: data.area_sqm,
          is_active: data.is_active,
        })
        .eq('id', farmId);
      assertNoError(error, 'Gagal memperbarui profil peternakan');
      await logAudit({ entityType: 'farms', entityId: farmId, actionType: 'update', afterData: data });
      return { ok: true, status: 'applied', id: farmId };
    }

    case 'create_location': {
      assertPermission(role, 'master.write');
      const data = farmLocationSchema.parse(payload);
      const id = crypto.randomUUID();
      const { error } = await supabase.from('farm_locations').insert({
        id,
        farm_id: farmId,
        code: data.code.toUpperCase(),
        name: data.name,
        location_type: data.location_type,
        description: data.description ?? null,
        area_sqm: data.area_sqm,
        created_by: userId,
      });
      assertNoError(error, 'Gagal menyimpan lokasi peternakan');
      await logAudit({ entityType: 'farm_locations', entityId: id, actionType: 'create', afterData: data });
      return { ok: true, status: 'applied', id };
    }

    case 'create_housing': {
      assertPermission(role, 'master.write');
      const data = housingUnitSchema.parse(payload);
      const id = crypto.randomUUID();
      const { error } = await supabase.from('housing_units').insert({
        id,
        farm_id: farmId,
        location_id: data.location_id,
        code: data.code.toUpperCase(),
        name: data.name,
        housing_type: data.housing_type,
        capacity: data.capacity,
        status: data.status,
        allowed_livestock_groups: data.allowed_livestock_groups,
        notes: data.notes ?? null,
        created_by: userId,
      });
      assertNoError(error, 'Gagal menyimpan data kandang');
      await logAudit({ entityType: 'housing_units', entityId: id, actionType: 'create', afterData: data });
      return { ok: true, status: 'applied', id };
    }

    case 'create_animal_group': {
      assertPermission(role, 'ops.write');
      const data = animalGroupSchema.parse(payload);

      if (data.housing_unit_id) {
        const [{ data: sp }, { data: hs }, { data: occGroups }] = await Promise.all([
          supabase.from('species').select('livestock_group').eq('id', data.species_id).maybeSingle(),
          supabase
            .from('housing_units')
            .select('capacity, allowed_livestock_groups')
            .eq('id', data.housing_unit_id)
            .eq('farm_id', farmId)
            .maybeSingle(),
          supabase
            .from('animal_groups')
            .select('current_population')
            .eq('farm_id', farmId)
            .eq('housing_unit_id', data.housing_unit_id)
            .eq('status', 'active'),
        ]);
        const currentOccupied = (occGroups ?? []).reduce(
          (acc, g) => acc + Number(g.current_population ?? 0),
          0
        );
        if (sp && hs) {
          const check = validateHousingCapacity({
            capacity: Number(hs.capacity),
            currentOccupied,
            incomingCount: data.initial_population,
            allowedLivestockGroups: hs.allowed_livestock_groups as LivestockGroup[],
            targetLivestockGroup: sp.livestock_group as LivestockGroup,
          });
          if (!check.isAllowedCommodity) throw new Error(check.warnings[0]);
          if (check.exceedsCapacity && !data.allow_capacity_warning) {
            throw new Error(
              `${check.warnings[0]} Centang konfirmasi kapasitas apabila tetap ingin melanjutkan.`
            );
          }
          warnings.push(...check.warnings);
        }
      }

      const id = crypto.randomUUID();
      const { error } = await supabase.from('animal_groups').insert({
        id,
        farm_id: farmId,
        species_id: data.species_id,
        breed_id: data.breed_id,
        housing_unit_id: data.housing_unit_id,
        code: data.code.toUpperCase(),
        name: data.name,
        group_classification: data.group_classification,
        origin_source: data.origin_source ?? null,
        supplier_name: data.supplier_name ?? null,
        entry_date: data.entry_date,
        initial_age_days: data.initial_age_days,
        initial_population: data.initial_population,
        current_population: data.initial_population,
        initial_avg_weight_kg: data.initial_avg_weight_kg,
        seed_unit_price: data.seed_unit_price,
        target_harvest_date: data.target_harvest_date || null,
        target_harvest_weight_kg: data.target_harvest_weight_kg,
        status: data.status,
        notes: data.notes ?? null,
        created_by: userId,
      });
      assertNoError(error, 'Gagal menyimpan kelompok/batch ternak');

      const initWeightTotal =
        data.initial_avg_weight_kg !== null
          ? Number((data.initial_avg_weight_kg * data.initial_population).toFixed(3))
          : null;
      await supabase.from('population_events').insert({
        farm_id: farmId,
        group_id: id,
        housing_unit_id: data.housing_unit_id,
        event_date: data.entry_date,
        event_type: 'initial',
        quantity: data.initial_population,
        total_weight_kg: initWeightTotal,
        cause_or_reason: 'Populasi awal masuk kandang',
        recorded_by: userId,
      });

      await logAudit({ entityType: 'animal_groups', entityId: id, actionType: 'create', afterData: data });
      return { ok: true, status: 'applied', id, warnings };
    }

    case 'create_animal': {
      assertPermission(role, 'ops.write');
      const data = animalSchema.parse(payload);

      if (data.housing_unit_id) {
        const [{ data: sp }, { data: hs }, { count }] = await Promise.all([
          supabase.from('species').select('livestock_group').eq('id', data.species_id).maybeSingle(),
          supabase
            .from('housing_units')
            .select('capacity, allowed_livestock_groups')
            .eq('id', data.housing_unit_id)
            .eq('farm_id', farmId)
            .maybeSingle(),
          supabase
            .from('animals')
            .select('id', { count: 'exact', head: true })
            .eq('farm_id', farmId)
            .eq('housing_unit_id', data.housing_unit_id)
            .eq('status', 'active')
            .is('group_id', null),
        ]);
        if (sp && hs) {
          const check = validateHousingCapacity({
            capacity: Number(hs.capacity),
            currentOccupied: count ?? 0,
            incomingCount: 1,
            allowedLivestockGroups: hs.allowed_livestock_groups as LivestockGroup[],
            targetLivestockGroup: sp.livestock_group as LivestockGroup,
          });
          if (!check.isAllowedCommodity) throw new Error(check.warnings[0]);
          if (check.exceedsCapacity && !data.allow_capacity_warning) {
            throw new Error(
              `${check.warnings[0]} Centang konfirmasi kapasitas apabila tetap ingin melanjutkan.`
            );
          }
          warnings.push(...check.warnings);
        }
      }

      const id = crypto.randomUUID();
      const { error } = await supabase.from('animals').insert({
        id,
        farm_id: farmId,
        species_id: data.species_id,
        breed_id: data.breed_id,
        group_id: data.group_id,
        housing_unit_id: data.housing_unit_id,
        animal_code: data.animal_code.toUpperCase(),
        ear_tag: data.ear_tag || null,
        name: data.name || null,
        sex: data.sex,
        birth_date: data.birth_date || null,
        entry_date: data.entry_date,
        origin_type: data.origin_type,
        origin_source: data.origin_source || null,
        initial_weight_kg: data.initial_weight_kg,
        current_weight_kg: data.initial_weight_kg,
        color_markings: data.color_markings || null,
        dam_code: data.dam_code || null,
        sire_code: data.sire_code || null,
        production_stage: data.production_stage,
        purchase_price: data.purchase_price,
        notes: data.notes || null,
        created_by: userId,
      });
      assertNoError(error, 'Gagal menyimpan identitas individu ternak');
      await logAudit({ entityType: 'animals', entityId: id, actionType: 'create', afterData: data });
      return { ok: true, status: 'applied', id, warnings };
    }

    case 'record_population_event': {
      assertPermission(role, 'ops.write');
      const data = populationEventSchema.parse(payload);

      if (data.idempotency_key) {
        const { data: dup } = await supabase
          .from('population_events')
          .select('id')
          .eq('idempotency_key', data.idempotency_key)
          .maybeSingle();
        if (dup?.id) return { ok: true, status: 'already_applied', id: String(dup.id) };
      }

      const sign = ['addition', 'birth', 'transfer_in'].includes(data.event_type) ? 1 : -1;

      if (data.group_id) {
        const { data: grp } = await supabase
          .from('animal_groups')
          .select('current_population')
          .eq('id', data.group_id)
          .eq('farm_id', farmId)
          .maybeSingle();
        if (!grp) throw new Error('Kelompok ternak tidak ditemukan.');
        const nextPop = Number(grp.current_population) + sign * data.quantity;
        if (nextPop < 0) {
          throw new Error(
            `Populasi tidak mencukupi: pengurangan ${data.quantity} ekor melebihi populasi aktif (${grp.current_population} ekor).`
          );
        }
        await supabase
          .from('animal_groups')
          .update({ current_population: nextPop })
          .eq('id', data.group_id);
      } else if (data.animal_id) {
        const statusMap: Record<string, string> = {
          mortality: 'deceased',
          cull: 'culled',
          sale: 'sold',
          transfer_out: 'transferred_out',
        };
        await supabase
          .from('animals')
          .update({ status: statusMap[data.event_type] ?? 'active' })
          .eq('id', data.animal_id)
          .eq('farm_id', farmId);
      }

      const id = crypto.randomUUID();
      const { error } = await supabase.from('population_events').insert({
        id,
        farm_id: farmId,
        group_id: data.group_id,
        animal_id: data.animal_id,
        housing_unit_id: data.housing_unit_id,
        event_date: data.event_date,
        event_type: data.event_type,
        quantity: data.quantity,
        total_weight_kg: data.total_weight_kg,
        cause_or_reason: data.cause_or_reason,
        notes: data.notes ?? null,
        idempotency_key: data.idempotency_key ?? null,
        recorded_by: userId,
      });
      assertNoError(error, 'Gagal mencatat kejadian populasi');
      await logAudit({ entityType: 'population_events', entityId: id, actionType: 'create', afterData: data });
      return { ok: true, status: 'applied', id };
    }

    case 'record_animal_movement': {
      assertPermission(role, 'ops.write');
      const data = animalMovementSchema.parse(payload);
      const id = crypto.randomUUID();

      if (data.group_id) {
        await supabase
          .from('animal_groups')
          .update({ housing_unit_id: data.to_housing_unit_id })
          .eq('id', data.group_id)
          .eq('farm_id', farmId);
      } else if (data.animal_id) {
        await supabase
          .from('animals')
          .update({ housing_unit_id: data.to_housing_unit_id })
          .eq('id', data.animal_id)
          .eq('farm_id', farmId);
      }

      const { error } = await supabase.from('animal_movements').insert({
        id,
        farm_id: farmId,
        animal_id: data.animal_id,
        group_id: data.group_id,
        from_housing_unit_id: data.from_housing_unit_id,
        to_housing_unit_id: data.to_housing_unit_id,
        movement_date: data.movement_date,
        quantity: data.quantity,
        reason: data.reason,
        recorded_by: userId,
      });
      assertNoError(error, 'Gagal mencatat perpindahan kandang');
      await logAudit({ entityType: 'animal_movements', entityId: id, actionType: 'create', afterData: data });
      return { ok: true, status: 'applied', id };
    }

    case 'record_weight': {
      assertPermission(role, 'ops.write');
      const data = weightRecordSchema.parse(payload);

      if (data.idempotency_key) {
        const { data: dup } = await supabase
          .from('weight_records')
          .select('id')
          .eq('idempotency_key', data.idempotency_key)
          .maybeSingle();
        if (dup?.id) return { ok: true, status: 'already_applied', id: String(dup.id) };
      }

      const id = crypto.randomUUID();
      const { error } = await supabase.from('weight_records').insert({
        id,
        farm_id: farmId,
        animal_id: data.animal_id,
        group_id: data.group_id,
        record_date: data.record_date,
        measurement_mode: data.measurement_mode,
        age_days: data.age_days,
        sample_size: data.sample_size,
        weight_kg: data.weight_kg,
        min_weight_kg: data.min_weight_kg,
        max_weight_kg: data.max_weight_kg,
        height_cm: data.height_cm,
        body_condition_score: data.body_condition_score,
        weighing_method: data.weighing_method ?? null,
        recorded_by_name: data.recorded_by_name,
        notes: data.notes ?? null,
        idempotency_key: data.idempotency_key ?? null,
        created_by: userId,
      });
      assertNoError(error, 'Gagal menyimpan penimbangan');

      if (data.animal_id && data.measurement_mode === 'individual') {
        await supabase
          .from('animals')
          .update({ current_weight_kg: data.weight_kg })
          .eq('id', data.animal_id)
          .eq('farm_id', farmId);
      }

      await logAudit({ entityType: 'weight_records', entityId: id, actionType: 'create', afterData: data });
      return { ok: true, status: 'applied', id };
    }

    case 'create_feed_material': {
      assertPermission(role, 'master.write');
      const data = feedMaterialSchema.parse(payload);
      const id = crypto.randomUUID();
      const { error } = await supabase.from('feed_materials').insert({
        id,
        farm_id: farmId,
        code: data.code.toUpperCase(),
        name: data.name,
        category: data.category,
        unit: data.unit,
        dry_matter_pct: data.dry_matter_pct,
        energy_kcal_per_kg: data.energy_kcal_per_kg,
        tdn_pct: data.tdn_pct,
        crude_protein_pct: data.crude_protein_pct,
        crude_fiber_pct: data.crude_fiber_pct,
        crude_fat_pct: data.crude_fat_pct,
        unit_price: data.unit_price,
        supplier_name: data.supplier_name ?? null,
        created_by: userId,
      });
      assertNoError(error, 'Gagal menyimpan bahan pakan');
      await logAudit({ entityType: 'feed_materials', entityId: id, actionType: 'create', afterData: data });
      return { ok: true, status: 'applied', id };
    }

    case 'create_feed_formulation': {
      assertPermission(role, 'formulation.write');
      const data = feedFormulationSchema.parse(payload);
      const id = crypto.randomUUID();
      const { error } = await supabase.from('feed_formulations').insert({
        id,
        farm_id: farmId,
        code: data.code.toUpperCase(),
        name: data.name,
        target_livestock_group: data.target_livestock_group,
        production_phase: data.production_phase,
        batch_size_kg: data.batch_size_kg,
        notes: data.notes ?? null,
        created_by: userId,
      });
      assertNoError(error, 'Gagal menyimpan resep formulasi pakan');

      if (data.items.length > 0) {
        const rows = data.items.map((item) => ({
          formulation_id: id,
          feed_material_id: item.feed_material_id,
          percentage: item.percentage,
          quantity_kg: Number(((item.percentage / 100) * data.batch_size_kg).toFixed(3)),
        }));
        const { error: itemErr } = await supabase.from('feed_formulation_items').insert(rows);
        assertNoError(itemErr, 'Gagal menyimpan komposisi bahan formulasi');
      }

      await logAudit({ entityType: 'feed_formulations', entityId: id, actionType: 'create', afterData: data });
      return { ok: true, status: 'applied', id };
    }

    case 'record_feed': {
      assertPermission(role, 'ops.write');
      const data = feedRecordSchema.parse(payload);

      if (data.idempotency_key) {
        const { data: dup } = await supabase
          .from('feed_records')
          .select('id')
          .eq('idempotency_key', data.idempotency_key)
          .maybeSingle();
        if (dup?.id) return { ok: true, status: 'already_applied', id: String(dup.id) };
      }

      const consumedKg = Number((data.quantity_offered_kg - data.quantity_leftover_kg).toFixed(3));
      let appliedUnitCost = data.unit_cost;
      let invTxId: string | null = null;

      if (data.deduct_inventory && data.inventory_item_id) {
        const { data: item } = await supabase
          .from('inventory_items')
          .select('current_stock, weighted_avg_cost, min_stock, name, unit')
          .eq('id', data.inventory_item_id)
          .eq('farm_id', farmId)
          .maybeSingle();

        if (item) {
          const step = computeNextInventoryLedgerStep({
            currentStock: Number(item.current_stock),
            currentWac: Number(item.weighted_avg_cost),
            transactionType: 'out_usage',
            quantity: data.quantity_offered_kg,
          });
          appliedUnitCost = step.appliedUnitCost;
          invTxId = crypto.randomUUID();
          await supabase.from('inventory_transactions').insert({
            id: invTxId,
            farm_id: farmId,
            inventory_item_id: data.inventory_item_id,
            transaction_date: data.feed_date,
            transaction_type: 'out_usage',
            quantity: data.quantity_offered_kg,
            signed_quantity: step.signedQuantity,
            unit_cost: step.appliedUnitCost,
            total_cost: step.totalCost,
            balance_after: step.balanceAfter,
            wac_after: step.wacAfter,
            reference_entity_type: 'feed_record',
            notes: `Pemakaian pakan harian: ${data.feed_name}`,
            created_by: userId,
          });
          await supabase
            .from('inventory_items')
            .update({ current_stock: step.balanceAfter })
            .eq('id', data.inventory_item_id);
        }
      }

      const totalCost = Number((data.quantity_offered_kg * appliedUnitCost).toFixed(2));
      const id = crypto.randomUUID();
      const { error } = await supabase.from('feed_records').insert({
        id,
        farm_id: farmId,
        group_id: data.group_id,
        animal_id: data.animal_id,
        feed_material_id: data.feed_material_id,
        inventory_transaction_id: invTxId,
        feed_date: data.feed_date,
        feed_name: data.feed_name,
        feed_category: data.feed_category,
        quantity_offered_kg: data.quantity_offered_kg,
        quantity_leftover_kg: data.quantity_leftover_kg,
        quantity_consumed_kg: consumedKg,
        water_consumed_liters: data.water_consumed_liters,
        unit_cost: appliedUnitCost,
        total_cost: totalCost,
        notes: data.notes ?? null,
        idempotency_key: data.idempotency_key ?? null,
        recorded_by: userId,
      });
      assertNoError(error, 'Gagal menyimpan pemberian pakan');
      await logAudit({
        entityType: 'feed_records',
        entityId: id,
        actionType: 'create',
        afterData: { ...data, quantity_consumed_kg: consumedKg, total_cost: totalCost },
      });
      return { ok: true, status: 'applied', id };
    }

    case 'record_health': {
      assertPermission(role, 'health.write');
      const data = healthRecordSchema.parse(payload);

      if (data.idempotency_key) {
        const { data: dup } = await supabase
          .from('health_records')
          .select('id')
          .eq('idempotency_key', data.idempotency_key)
          .maybeSingle();
        if (dup?.id) return { ok: true, status: 'already_applied', id: String(dup.id) };
      }

      const id = crypto.randomUUID();
      const { error } = await supabase.from('health_records').insert({
        id,
        farm_id: farmId,
        animal_id: data.animal_id,
        group_id: data.group_id,
        checkup_date: data.checkup_date,
        record_type: data.record_type,
        affected_count: data.affected_count,
        symptoms: data.symptoms,
        tentative_diagnosis: data.tentative_diagnosis || null,
        diagnosis_status: data.diagnosis_status,
        action_taken: data.action_taken || null,
        recovery_status: data.recovery_status,
        examiner_name: data.examiner_name,
        follow_up_date: data.follow_up_date || null,
        notes: data.notes || null,
        idempotency_key: data.idempotency_key ?? null,
        created_by: userId,
      });
      assertNoError(error, 'Gagal menyimpan pemeriksaan kesehatan');

      if (data.medicine_name && data.dosage) {
        let safeDate: string | null = null;
        if (data.withdrawal_period_days > 0) {
          const dt = new Date(`${data.checkup_date}T00:00:00Z`);
          dt.setUTCDate(dt.getUTCDate() + data.withdrawal_period_days);
          safeDate = dt.toISOString().slice(0, 10);
        }
        await supabase.from('treatment_records').insert({
          farm_id: farmId,
          health_record_id: id,
          animal_id: data.animal_id,
          group_id: data.group_id,
          treatment_date: data.checkup_date,
          medicine_name: data.medicine_name,
          dosage: data.dosage,
          withdrawal_period_days: data.withdrawal_period_days,
          safe_consumption_date: safeDate,
          administered_by: data.examiner_name,
          cost: data.treatment_cost,
          created_by: userId,
        });
      }

      if (data.follow_up_date) {
        await supabase.from('tasks').insert({
          farm_id: farmId,
          task_category: 'health_checkup',
          title: `Pemeriksaan Ulang Kesehatan (${data.examiner_name})`,
          description: data.symptoms,
          due_date: data.follow_up_date,
          priority: 'high',
          animal_id: data.animal_id,
          group_id: data.group_id,
          created_by: userId,
        });
      }

      await logAudit({ entityType: 'health_records', entityId: id, actionType: 'create', afterData: data });
      return { ok: true, status: 'applied', id };
    }

    case 'record_vaccination': {
      assertPermission(role, 'health.write');
      const data = vaccinationRecordSchema.parse(payload);
      const id = crypto.randomUUID();
      const { error } = await supabase.from('vaccination_records').insert({
        id,
        farm_id: farmId,
        animal_id: data.animal_id,
        group_id: data.group_id,
        vaccination_date: data.vaccination_date,
        vaccine_name: data.vaccine_name,
        disease_target: data.disease_target,
        batch_number: data.batch_number || null,
        dosage: data.dosage,
        method: data.method || null,
        vaccinated_count: data.vaccinated_count,
        administered_by: data.administered_by,
        next_schedule_date: data.next_schedule_date || null,
        cost: data.cost,
        notes: data.notes || null,
        created_by: userId,
      });
      assertNoError(error, 'Gagal menyimpan catatan vaksinasi');

      if (data.next_schedule_date) {
        await supabase.from('tasks').insert({
          farm_id: farmId,
          task_category: 'vaccination',
          title: `Jadwal Vaksinasi Berikutnya: ${data.vaccine_name}`,
          description: `Target penyakit: ${data.disease_target}`,
          due_date: data.next_schedule_date,
          priority: 'high',
          animal_id: data.animal_id,
          group_id: data.group_id,
          created_by: userId,
        });
      }

      await logAudit({ entityType: 'vaccination_records', entityId: id, actionType: 'create', afterData: data });
      return { ok: true, status: 'applied', id };
    }

    case 'record_mating': {
      assertPermission(role, 'reproduction.write');
      const data = reproductionMatingSchema.parse(payload);
      const { data: dam } = await supabase
        .from('animals')
        .select('species_id')
        .eq('id', data.female_animal_id)
        .eq('farm_id', farmId)
        .maybeSingle();
      if (!dam) throw new Error('Induk betina tidak ditemukan.');

      const { data: sp } = await supabase
        .from('species')
        .select('default_gestation_days')
        .eq('id', dam.species_id)
        .maybeSingle();

      let expectedBirth = data.expected_birth_date || null;
      if (!expectedBirth && sp?.default_gestation_days) {
        const dt = new Date(`${data.mating_date}T00:00:00Z`);
        dt.setUTCDate(dt.getUTCDate() + Number(sp.default_gestation_days));
        expectedBirth = dt.toISOString().slice(0, 10);
      }

      const id = crypto.randomUUID();
      const { error } = await supabase.from('reproduction_records').insert({
        id,
        farm_id: farmId,
        species_id: dam.species_id,
        female_animal_id: data.female_animal_id,
        male_animal_id: data.male_animal_id,
        sire_straw_or_code: data.sire_straw_or_code || null,
        estrus_date: data.estrus_date || null,
        mating_date: data.mating_date,
        mating_method: data.mating_method,
        inseminator_name: data.inseminator_name || null,
        service_number: data.service_number,
        expected_birth_date: expectedBirth,
        status: 'bred',
        notes: data.notes || null,
        created_by: userId,
      });
      assertNoError(error, 'Gagal menyimpan catatan perkawinan/IB');
      await logAudit({ entityType: 'reproduction_records', entityId: id, actionType: 'create', afterData: data });
      return { ok: true, status: 'applied', id };
    }

    case 'record_pregnancy_check': {
      assertPermission(role, 'reproduction.write');
      const data = pregnancyCheckSchema.parse(payload);
      const { data: rep } = await supabase
        .from('reproduction_records')
        .select('female_animal_id')
        .eq('id', data.reproduction_record_id)
        .eq('farm_id', farmId)
        .maybeSingle();
      if (!rep) throw new Error('Catatan perkawinan tidak ditemukan.');

      const id = crypto.randomUUID();
      const { error } = await supabase.from('pregnancy_checks').insert({
        id,
        farm_id: farmId,
        reproduction_record_id: data.reproduction_record_id,
        female_animal_id: rep.female_animal_id,
        check_date: data.check_date,
        method: data.method,
        result: data.result,
        estimated_gestation_days: data.estimated_gestation_days,
        examiner_name: data.examiner_name,
        notes: data.notes || null,
        created_by: userId,
      });
      assertNoError(error, 'Gagal menyimpan pemeriksaan kebuntingan');

      const nextStatus =
        data.result === 'positive'
          ? 'pregnant'
          : data.result === 'negative'
            ? 'not_pregnant'
            : 'bred';
      await supabase
        .from('reproduction_records')
        .update({ status: nextStatus })
        .eq('id', data.reproduction_record_id);

      return { ok: true, status: 'applied', id };
    }

    case 'record_birth': {
      assertPermission(role, 'reproduction.write');
      const data = birthRecordSchema.parse(payload);
      const totalBorn = data.born_alive + data.stillborn;
      const id = crypto.randomUUID();

      const { error } = await supabase.from('birth_records').insert({
        id,
        farm_id: farmId,
        reproduction_record_id: data.reproduction_record_id,
        female_animal_id: data.female_animal_id,
        male_animal_id: data.male_animal_id,
        birth_date: data.birth_date,
        total_born: totalBorn,
        born_alive: data.born_alive,
        stillborn: data.stillborn,
        dam_condition: data.dam_condition,
        offspring_condition: data.offspring_condition || null,
        avg_birth_weight_kg: data.avg_birth_weight_kg,
        target_weaning_date: data.target_weaning_date || null,
        notes: data.notes || null,
        created_by: userId,
      });
      assertNoError(error, 'Gagal menyimpan catatan kelahiran');

      if (data.reproduction_record_id) {
        await supabase
          .from('reproduction_records')
          .update({ status: 'birthed' })
          .eq('id', data.reproduction_record_id)
          .eq('farm_id', farmId);
      }

      return { ok: true, status: 'applied', id };
    }

    case 'record_weaning': {
      assertPermission(role, 'reproduction.write');
      const data = weaningRecordSchema.parse(payload);
      const { data: bRec } = await supabase
        .from('birth_records')
        .select('female_animal_id')
        .eq('id', data.birth_record_id)
        .eq('farm_id', farmId)
        .maybeSingle();
      if (!bRec) throw new Error('Riwayat kelahiran tidak ditemukan.');

      const totalWeight =
        data.avg_weaning_weight_kg !== null
          ? Number((data.avg_weaning_weight_kg * data.weaned_count).toFixed(3))
          : null;
      const id = crypto.randomUUID();

      const { error } = await supabase.from('weaning_records').insert({
        id,
        farm_id: farmId,
        birth_record_id: data.birth_record_id,
        female_animal_id: bRec.female_animal_id,
        weaning_date: data.weaning_date,
        weaned_count: data.weaned_count,
        pre_weaning_mortality: data.pre_weaning_mortality,
        avg_weaning_weight_kg: data.avg_weaning_weight_kg,
        total_weaning_weight_kg: totalWeight,
        destination_group_id: data.destination_group_id,
        notes: data.notes || null,
        created_by: userId,
      });
      assertNoError(error, 'Gagal menyimpan catatan penyapihan');

      if (data.destination_group_id && data.weaned_count > 0) {
        const { data: destGrp } = await supabase
          .from('animal_groups')
          .select('current_population')
          .eq('id', data.destination_group_id)
          .eq('farm_id', farmId)
          .maybeSingle();
        if (destGrp) {
          await supabase
            .from('animal_groups')
            .update({ current_population: Number(destGrp.current_population) + data.weaned_count })
            .eq('id', data.destination_group_id);
        }
        await supabase.from('population_events').insert({
          farm_id: farmId,
          group_id: data.destination_group_id,
          event_date: data.weaning_date,
          event_type: 'transfer_in',
          quantity: data.weaned_count,
          total_weight_kg: totalWeight,
          cause_or_reason: 'Masuk dari penyapihan kelahiran internal',
          recorded_by: userId,
        });
      }

      return { ok: true, status: 'applied', id };
    }

    case 'record_egg_production': {
      assertPermission(role, 'ops.write');
      const data = eggProductionSchema.parse(payload);

      if (data.idempotency_key) {
        const { data: dup } = await supabase
          .from('production_records')
          .select('id')
          .eq('idempotency_key', data.idempotency_key)
          .maybeSingle();
        if (dup?.id) return { ok: true, status: 'already_applied', id: String(dup.id) };
      }

      const eggsTotal =
        data.eggs_normal + data.eggs_cracked + data.eggs_abnormal + data.eggs_culled;
      const id = crypto.randomUUID();
      const { error } = await supabase.from('production_records').insert({
        id,
        farm_id: farmId,
        production_category: 'eggs',
        group_id: data.group_id,
        record_date: data.record_date,
        output_unit: 'butir',
        live_hen_population: data.live_hen_population,
        eggs_total: eggsTotal,
        eggs_normal: data.eggs_normal,
        eggs_cracked: data.eggs_cracked,
        eggs_abnormal: data.eggs_abnormal,
        eggs_culled: data.eggs_culled,
        eggs_weight_kg: data.eggs_weight_kg,
        eggs_sold: data.eggs_sold,
        total_quantity: eggsTotal,
        marketable_quantity: data.eggs_normal,
        notes: data.notes || null,
        idempotency_key: data.idempotency_key ?? null,
        created_by: userId,
      });
      assertNoError(error, 'Gagal menyimpan produksi telur');
      return { ok: true, status: 'applied', id };
    }

    case 'record_milk_production': {
      assertPermission(role, 'ops.write');
      const data = milkProductionSchema.parse(payload);

      if (data.idempotency_key) {
        const { data: dup } = await supabase
          .from('production_records')
          .select('id')
          .eq('idempotency_key', data.idempotency_key)
          .maybeSingle();
        if (dup?.id) return { ok: true, status: 'already_applied', id: String(dup.id) };
      }

      const totalLiters = Number(
        (data.milk_morning_liters + data.milk_noon_liters + data.milk_evening_liters).toFixed(2)
      );
      if (totalLiters <= 0) {
        throw new Error('Total pemerahan susu (pagi + siang + sore) harus lebih dari 0 liter.');
      }
      const marketable = Math.min(data.marketable_liters, totalLiters);
      const id = crypto.randomUUID();

      const { error } = await supabase.from('production_records').insert({
        id,
        farm_id: farmId,
        production_category: 'milk',
        animal_id: data.animal_id,
        record_date: data.record_date,
        output_unit: 'liter',
        lactation_period: data.lactation_period,
        milk_morning_liters: data.milk_morning_liters,
        milk_noon_liters: data.milk_noon_liters,
        milk_evening_liters: data.milk_evening_liters,
        milk_quality_grade: data.milk_quality_grade || null,
        total_quantity: totalLiters,
        marketable_quantity: marketable,
        notes: data.notes || null,
        idempotency_key: data.idempotency_key ?? null,
        created_by: userId,
      });
      assertNoError(error, 'Gagal menyimpan produksi susu');
      return { ok: true, status: 'applied', id };
    }

    case 'create_inventory_item': {
      assertPermission(role, 'inventory.write');
      const data = inventoryItemSchema.parse(payload);
      const id = crypto.randomUUID();

      const { error } = await supabase.from('inventory_items').insert({
        id,
        farm_id: farmId,
        code: data.code.toUpperCase(),
        name: data.name,
        item_category: data.item_category,
        unit: data.unit,
        min_stock: data.min_stock,
        current_stock: data.initial_stock,
        weighted_avg_cost: data.initial_unit_cost,
        nearest_expiry_date: data.nearest_expiry_date || null,
        created_by: userId,
      });
      assertNoError(error, 'Gagal menyimpan item persediaan');

      if (data.initial_stock > 0) {
        const totalCost = Number((data.initial_stock * data.initial_unit_cost).toFixed(2));
        await supabase.from('inventory_transactions').insert({
          farm_id: farmId,
          inventory_item_id: id,
          transaction_date: new Date().toISOString().slice(0, 10),
          transaction_type: 'initial_stock',
          quantity: data.initial_stock,
          signed_quantity: data.initial_stock,
          unit_cost: data.initial_unit_cost,
          total_cost: totalCost,
          balance_after: data.initial_stock,
          wac_after: data.initial_unit_cost,
          notes: 'Saldo awal persediaan',
          created_by: userId,
        });
      }

      await logAudit({ entityType: 'inventory_items', entityId: id, actionType: 'create', afterData: data });
      return { ok: true, status: 'applied', id };
    }

    case 'record_inventory_transaction': {
      assertPermission(role, 'ops.write');
      const data = inventoryTransactionSchema.parse(payload);

      const { data: item } = await supabase
        .from('inventory_items')
        .select('name, unit, current_stock, weighted_avg_cost, min_stock')
        .eq('id', data.inventory_item_id)
        .eq('farm_id', farmId)
        .maybeSingle();
      if (!item) throw new Error('Item persediaan tidak ditemukan.');

      const step = computeNextInventoryLedgerStep({
        currentStock: Number(item.current_stock),
        currentWac: Number(item.weighted_avg_cost),
        transactionType: data.transaction_type,
        quantity: data.quantity,
        unitCost: data.unit_cost,
      });

      const id = crypto.randomUUID();
      const { error } = await supabase.from('inventory_transactions').insert({
        id,
        farm_id: farmId,
        inventory_item_id: data.inventory_item_id,
        transaction_date: data.transaction_date,
        transaction_type: data.transaction_type,
        quantity: data.quantity,
        signed_quantity: step.signedQuantity,
        unit_cost: step.appliedUnitCost,
        total_cost: step.totalCost,
        balance_after: step.balanceAfter,
        wac_after: step.wacAfter,
        notes: data.notes,
        created_by: userId,
      });
      assertNoError(error, 'Gagal menyimpan transaksi persediaan');

      if (['owner', 'administrator', 'manager'].includes(role)) {
        await supabase
          .from('inventory_items')
          .update({ current_stock: step.balanceAfter, weighted_avg_cost: step.wacAfter })
          .eq('id', data.inventory_item_id);

        if (
          data.transaction_type === 'out_usage' &&
          data.allocate_to_group_id &&
          data.target_output_type
        ) {
          await supabase.from('production_cost_allocations').insert({
            farm_id: farmId,
            allocation_date: data.transaction_date,
            source_type: 'inventory_usage',
            inventory_transaction_id: id,
            cost_behavior: 'variable',
            cost_traceability: 'direct',
            target_output_type: data.target_output_type,
            group_id: data.allocate_to_group_id,
            allocated_amount: step.totalCost,
            notes: `Alokasi pemakaian stok ${item.name} (${data.quantity} ${item.unit})`,
            created_by: userId,
          });
        }
      }

      if (step.balanceAfter < Number(item.min_stock)) {
        warnings.push(
          `Perhatian: Stok ${item.name} (${step.balanceAfter} ${item.unit}) berada di bawah batas minimum (${item.min_stock} ${item.unit}).`
        );
        await supabase.from('notifications').insert({
          farm_id: farmId,
          severity: 'warning',
          category: 'inventory',
          title: `Stok ${item.name} di Bawah Minimum`,
          message: `Saldo stok saat ini ${step.balanceAfter} ${item.unit} (batas minimum: ${item.min_stock} ${item.unit}).`,
          action_url: '/inventory',
        });
      }

      await logAudit({
        entityType: 'inventory_transactions',
        entityId: id,
        actionType: 'create',
        afterData: { ...data, ...step },
      });
      return { ok: true, status: 'applied', id, warnings };
    }

    case 'record_financial_transaction': {
      assertPermission(role, 'finance.write');
      const data = financialTransactionSchema.parse(payload);

      const { data: cat } = await supabase
        .from('financial_categories')
        .select('code, cost_behavior, cost_traceability, is_inventory_purchase')
        .eq('id', data.category_id)
        .maybeSingle();
      if (!cat) throw new Error('Kategori keuangan tidak ditemukan.');

      const txCode = `TRX-${data.transaction_date.replace(/-/g, '')}-${crypto
        .randomBytes(2)
        .toString('hex')
        .toUpperCase()}`;
      const id = crypto.randomUUID();

      const { error } = await supabase.from('financial_transactions').insert({
        id,
        farm_id: farmId,
        category_id: data.category_id,
        transaction_code: txCode,
        transaction_date: data.transaction_date,
        flow_type: data.flow_type,
        amount: data.amount,
        payment_method: data.payment_method,
        counterparty: data.counterparty || null,
        group_id: data.group_id,
        animal_id: data.animal_id,
        description: data.description,
        created_by: userId,
      });
      assertNoError(error, 'Gagal menyimpan transaksi keuangan');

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
          await supabase.from('production_cost_allocations').insert({
            farm_id: farmId,
            allocation_date: data.transaction_date,
            source_type: sourceType,
            financial_transaction_id: id,
            cost_behavior: cat.cost_behavior ?? 'variable',
            cost_traceability: cat.cost_traceability ?? 'direct',
            target_output_type: data.target_output_type,
            group_id: data.group_id,
            animal_id: data.animal_id,
            allocated_amount: data.amount,
            notes: data.description,
            created_by: userId,
          });
        }
      }

      await logAudit({
        entityType: 'financial_transactions',
        entityId: id,
        actionType: 'create',
        afterData: data,
      });
      return { ok: true, status: 'applied', id, warnings };
    }

    case 'create_task': {
      assertPermission(role, 'ops.write');
      const data = taskSchema.parse(payload);
      const id = crypto.randomUUID();
      const { error } = await supabase.from('tasks').insert({
        id,
        farm_id: farmId,
        task_category: data.task_category,
        title: data.title,
        description: data.description || null,
        due_date: data.due_date,
        priority: data.priority,
        group_id: data.group_id,
        animal_id: data.animal_id,
        created_by: userId,
      });
      assertNoError(error, 'Gagal menyimpan jadwal kegiatan');
      return { ok: true, status: 'applied', id };
    }

    case 'toggle_task_status': {
      assertPermission(role, 'ops.write');
      const taskId = String(payload.id ?? '');
      const nextStatus = payload.status === 'completed' ? 'completed' : 'pending';
      const { error } = await supabase
        .from('tasks')
        .update({
          status: nextStatus,
          completed_at: nextStatus === 'completed' ? new Date().toISOString() : null,
        })
        .eq('id', taskId)
        .eq('farm_id', farmId);
      assertNoError(error, 'Gagal memperbarui status jadwal');
      return { ok: true, status: 'applied', id: taskId };
    }

    case 'update_task_versioned': {
      assertPermission(role, 'ops.write');
      const taskId = String(payload.id ?? '');
      const baseVersion = Number(payload.base_version ?? 0);
      const mutationId = String(payload.mutation_id ?? crypto.randomUUID());
      const idempotencyKey = String(payload.idempotency_key ?? mutationId);
      const clientTimestamp = String(payload.client_timestamp ?? new Date().toISOString());

      const { data: currentRow } = await supabase
        .from('tasks')
        .select('id, title, description, status, priority, due_date, version')
        .eq('id', taskId)
        .eq('farm_id', farmId)
        .maybeSingle();

      if (!currentRow) throw new Error('Jadwal kegiatan tidak ditemukan di server.');
      const serverVersion = Number(currentRow.version ?? 1);

      if (baseVersion > 0 && baseVersion !== serverVersion) {
        const conflictId = crypto.randomUUID();
        const conflictRec: SyncConflictRecord = {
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
          server_snapshot: currentRow as Record<string, unknown>,
          client_timestamp: clientTimestamp,
          detected_at: new Date().toISOString(),
          resolution_status: 'unresolved',
          resolution_notes: null,
        };

        await supabase.from('sync_conflicts').insert({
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
          resolution_status: 'unresolved',
        });

        await logAudit({
          entityType: 'sync_conflicts',
          entityId: conflictId,
          actionType: 'sync',
          beforeData: currentRow,
          afterData: payload,
          metadata: { clientBaseVersion: baseVersion, serverVersion },
        });

        return { ok: false, status: 'conflict', conflict: conflictRec };
      }

      const nextTitle = String(payload.title ?? currentRow.title);
      const nextStatus = String(payload.status ?? currentRow.status);
      const nextPriority = String(payload.priority ?? currentRow.priority);

      const { error } = await supabase
        .from('tasks')
        .update({ title: nextTitle, status: nextStatus, priority: nextPriority })
        .eq('id', taskId)
        .eq('farm_id', farmId);
      assertNoError(error, 'Gagal memperbarui jadwal kegiatan');

      await logAudit({
        entityType: 'tasks',
        entityId: taskId,
        actionType: 'update',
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

      const { data: conflict } = await supabase
        .from('sync_conflicts')
        .select('*')
        .eq('id', conflictId)
        .eq('farm_id', farmId)
        .maybeSingle();
      if (!conflict) throw new Error('Data konflik tidak ditemukan.');

      if (resolution === 'accepted_client' && conflict.entity_type === 'tasks') {
        const cp = (conflict.client_payload ?? {}) as Record<string, unknown>;
        const patch: Record<string, unknown> = {};
        if (cp.title) patch.title = String(cp.title);
        if (cp.status) patch.status = String(cp.status);
        if (cp.priority) patch.priority = String(cp.priority);
        if (Object.keys(patch).length > 0) {
          await supabase
            .from('tasks')
            .update(patch)
            .eq('id', String(conflict.entity_id))
            .eq('farm_id', farmId);
        }
      }

      await supabase
        .from('sync_conflicts')
        .update({
          resolution_status: resolution,
          resolved_by: userId,
          resolved_at: new Date().toISOString(),
          resolution_notes: notes,
        })
        .eq('id', conflictId);

      await logAudit({
        entityType: 'sync_conflicts',
        entityId: conflictId,
        actionType: 'conflict_resolved',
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
      const { error } = await supabase
        .from('farm_members')
        .update({ role_code: nextRole })
        .eq('id', memberId)
        .eq('farm_id', farmId);
      assertNoError(error, 'Gagal memperbarui peran anggota');
      await logAudit({
        entityType: 'farm_members',
        entityId: memberId,
        actionType: 'role_change',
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
      const expiresAt = new Date(Date.now() + 7 * 86400 * 1000).toISOString();
      const { error } = await supabase.from('farm_invitations').insert({
        id,
        farm_id: farmId,
        email,
        role_code: roleCode,
        token,
        expires_at: expiresAt,
        invited_by: userId,
      });
      assertNoError(error, 'Gagal membuat undangan anggota');
      return { ok: true, status: 'applied', id };
    }
  }
}
