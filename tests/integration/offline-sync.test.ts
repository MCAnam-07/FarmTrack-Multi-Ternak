import 'fake-indexeddb/auto';
import { beforeAll, describe, expect, it } from 'vitest';
import { enqueueOfflineMutation, getOfflineDb } from '@/lib/offline/dexie-db';
import { applyDomainMutation, getFarmWorkspaceSnapshot } from '@/lib/db/repository';

const USER_OPERATOR_FARM1 = '20000000-0000-4000-8000-000000000003';
const USER_MANAGER_FARM1 = '20000000-0000-4000-8000-000000000002';
const FARM_1_MAROS = '30000000-0000-4000-8000-000000000001';
const BROILER_GROUP = '35000000-0000-4000-8000-000000000001';
const SAMPLE_TASK_ID = '49000000-0000-4000-8000-000000000001';

describe('Offline IndexedDB Queue, Idempotent Sync & Version Conflict Reconciliation', () => {
  beforeAll(() => {
    process.env.FARMTRACK_LOCAL_PG_DIR = `.data/test-sync-pg-${Date.now()}`;
  });

  it('menyimpan mutasi offline di IndexedDB (Dexie) dengan atribut wajib dan menerapkan idempotency saat sinkronisasi', async () => {
    const queued = await enqueueOfflineMutation({
      userId: USER_OPERATOR_FARM1,
      farmId: FARM_1_MAROS,
      entityType: 'feed_records',
      operationType: 'create',
      action: 'record_feed',
      payload: {
        target_mode: 'group',
        group_id: BROILER_GROUP,
        feed_date: '2026-12-18',
        feed_name: 'Pakan Offline Kandang Broiler',
        feed_category: 'pakan_jadi',
        quantity_offered_kg: 30,
        quantity_leftover_kg: 1.5,
        unit_cost: 9100,
      },
    });

    expect(queued.id).toMatch(/^[0-9a-f-]{36}$/i);
    expect(queued.idempotency_key).toContain(FARM_1_MAROS);
    expect(queued.sync_status).toBe('pending');
    expect(queued.user_id).toBe(USER_OPERATOR_FARM1);
    expect(queued.farm_id).toBe(FARM_1_MAROS);

    const db = getOfflineDb();
    const stored = await db.offline_mutations.get(queued.id);
    expect(stored?.sync_status).toBe('pending');

    // Sinkronisasi pertama ke database PostgreSQL -> applied
    const sync1 = await applyDomainMutation({
      userId: USER_OPERATOR_FARM1,
      actorName: 'Rahmat Hidayat',
      farmId: FARM_1_MAROS,
      role: 'operator',
      action: queued.action,
      payload: queued.payload,
    });
    expect(sync1.status).toBe('applied');

    // Retry kedua dengan idempotency_key yang sama -> already_applied (tidak membuat catatan ganda!)
    const syncRetry = await applyDomainMutation({
      userId: USER_OPERATOR_FARM1,
      actorName: 'Rahmat Hidayat',
      farmId: FARM_1_MAROS,
      role: 'operator',
      action: queued.action,
      payload: queued.payload,
    });
    expect(syncRetry.status).toBe('already_applied');
    expect(syncRetry.id).toBe(sync1.id);
  });

  it('mendeteksi konflik versi (tanpa silent last-write-wins) dan mencatat rekonsiliasi manual ke audit_logs', async () => {
    // 1. Manager memperbarui jadwal di server lebih dulu (menaikkan version dari 1 -> 2)
    const serverUpdate = await applyDomainMutation({
      userId: USER_MANAGER_FARM1,
      actorName: 'Siti Aisyah, S.Pt.',
      farmId: FARM_1_MAROS,
      role: 'manager',
      action: 'update_task_versioned',
      payload: {
        id: SAMPLE_TASK_ID,
        title: 'Pemeriksaan Ulang Mastitis (Diperbarui Manager v2)',
        priority: 'urgent',
        status: 'pending',
        base_version: 1,
      },
    });
    expect(serverUpdate.status).toBe('applied');

    // 2. Operator yang sebelumnya offline dengan base_version: 1 mengirim perubahan bertentangan
    const staleOfflineUpdate = await applyDomainMutation({
      userId: USER_OPERATOR_FARM1,
      actorName: 'Rahmat Hidayat',
      farmId: FARM_1_MAROS,
      role: 'operator',
      action: 'update_task_versioned',
      payload: {
        id: SAMPLE_TASK_ID,
        title: 'Pemeriksaan Ulang Mastitis (Versi Offline Operator Lama)',
        priority: 'medium',
        status: 'completed',
        base_version: 1,
        mutation_id: crypto.randomUUID(),
        idempotency_key: `conflict-test-${Date.now()}`,
        client_timestamp: '2026-12-18T08:00:00.000Z',
      },
    });

    // DILARANG menimpa diam-diam: wajib mengembalikan status 'conflict'
    expect(staleOfflineUpdate.ok).toBe(false);
    expect(staleOfflineUpdate.status).toBe('conflict');
    expect(staleOfflineUpdate.conflict?.client_base_version).toBe(1);
    expect(staleOfflineUpdate.conflict?.server_current_version).toBe(2);

    // Pastikan data di server TIDAK tertimpa sebelum direkonsiliasi
    const snapBefore = await getFarmWorkspaceSnapshot(USER_MANAGER_FARM1, FARM_1_MAROS);
    const taskBefore = snapBefore.tasks.find((t) => t.id === SAMPLE_TASK_ID);
    expect(taskBefore?.title).toBe('Pemeriksaan Ulang Mastitis (Diperbarui Manager v2)');

    // 3. Rekonsiliasi eksplisit: pengguna memilih menerapkan perubahan perangkat klien
    const conflictId = staleOfflineUpdate.conflict!.id;
    const resolved = await applyDomainMutation({
      userId: USER_MANAGER_FARM1,
      actorName: 'Siti Aisyah, S.Pt.',
      farmId: FARM_1_MAROS,
      role: 'manager',
      action: 'resolve_sync_conflict',
      payload: {
        conflict_id: conflictId,
        resolution: 'accepted_client',
        notes: 'Disetujui dalam rapat kandang sore',
      },
    });
    expect(resolved.status).toBe('applied');

    const snapAfter = await getFarmWorkspaceSnapshot(USER_MANAGER_FARM1, FARM_1_MAROS);
    const taskAfter = snapAfter.tasks.find((t) => t.id === SAMPLE_TASK_ID);
    expect(taskAfter?.title).toBe('Pemeriksaan Ulang Mastitis (Versi Offline Operator Lama)');

    const resolvedConflict = snapAfter.syncConflicts.find((c) => c.id === conflictId);
    expect(resolvedConflict?.resolution_status).toBe('accepted_client');
    expect(
      snapAfter.auditLogs.some((a) => a.action === 'conflict_resolved' && a.entity_id === conflictId)
    ).toBe(true);
  });
});
