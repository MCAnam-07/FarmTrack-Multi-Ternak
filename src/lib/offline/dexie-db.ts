import Dexie, { type Table } from 'dexie';
import type { OfflineMutationItem } from '@/types/domain';
import type { MutationActionName, WorkspaceSnapshot } from '@/lib/db/repository';

export interface StoredOfflineMutation extends OfflineMutationItem {
  action: MutationActionName;
}

export interface CachedFarmSnapshotRow {
  cache_key: string; // `${userId}:${farmId}`
  user_id: string;
  farm_id: string;
  updated_at: string;
  snapshot: WorkspaceSnapshot;
}

export class FarmTrackOfflineDB extends Dexie {
  offline_mutations!: Table<StoredOfflineMutation, string>;
  farm_snapshots!: Table<CachedFarmSnapshotRow, string>;

  constructor() {
    super('FarmTrackMultiTernakOfflineDB');
    this.version(1).stores({
      offline_mutations:
        'id, idempotency_key, farm_id, user_id, entity_type, sync_status, local_timestamp',
      farm_snapshots: 'cache_key, farm_id, user_id, updated_at',
    });
  }
}

let dbInstance: FarmTrackOfflineDB | null = null;

export function getOfflineDb(): FarmTrackOfflineDB {
  if (!dbInstance) {
    dbInstance = new FarmTrackOfflineDB();
  }
  return dbInstance;
}

/**
 * Buat dan simpan mutasi offline ke IndexedDB sesuai spesifikasi Bagian 16:
 * UUID, Idempotency Key, Timestamp Lokal, User ID, Farm ID, Entity Type, Operation Type, Base Version, Sync Status.
 */
export async function enqueueOfflineMutation(params: {
  userId: string;
  farmId: string;
  entityType: OfflineMutationItem['entity_type'];
  entityId?: string;
  operationType?: OfflineMutationItem['operation_type'];
  baseVersion?: number;
  action: MutationActionName;
  payload: Record<string, unknown>;
}): Promise<StoredOfflineMutation> {
  const db = getOfflineDb();
  const id = crypto.randomUUID();
  const idempotencyKey = `${params.farmId}:${params.action}:${id}`;
  const item: StoredOfflineMutation = {
    id,
    idempotency_key: idempotencyKey,
    local_timestamp: new Date().toISOString(),
    server_timestamp: null,
    user_id: params.userId,
    farm_id: params.farmId,
    entity_type: params.entityType,
    entity_id: params.entityId ?? id,
    operation_type: params.operationType ?? 'create',
    base_version: params.baseVersion ?? 0,
    action: params.action,
    payload: {
      ...params.payload,
      idempotency_key: idempotencyKey,
    },
    sync_status: 'pending',
    retry_count: 0,
    error_message: null,
    conflict_id: null,
  };

  await db.offline_mutations.put(item);
  return item;
}

export async function cacheWorkspaceSnapshotLocally(
  userId: string,
  farmId: string,
  snapshot: WorkspaceSnapshot
): Promise<void> {
  const db = getOfflineDb();
  await db.farm_snapshots.put({
    cache_key: `${userId}:${farmId}`,
    user_id: userId,
    farm_id: farmId,
    updated_at: new Date().toISOString(),
    snapshot,
  });
}

export async function readCachedWorkspaceSnapshot(
  userId: string,
  farmId: string
): Promise<CachedFarmSnapshotRow | undefined> {
  const db = getOfflineDb();
  return db.farm_snapshots.get(`${userId}:${farmId}`);
}
