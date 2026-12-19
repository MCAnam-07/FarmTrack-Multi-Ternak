'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import {
  cacheWorkspaceSnapshotLocally,
  enqueueOfflineMutation,
  getOfflineDb,
  type StoredOfflineMutation,
} from '@/lib/offline/dexie-db';
import type { MutationActionName, WorkspaceSnapshot } from '@/lib/db/repository';
import type { OfflineMutationItem, SessionContext, SyncStatus } from '@/types/domain';

const OFFLINE_ELIGIBLE_ACTIONS: Partial<
  Record<MutationActionName, OfflineMutationItem['entity_type']>
> = {
  record_population_event: 'population_events',
  record_weight: 'weight_records',
  record_feed: 'feed_records',
  record_health: 'health_records',
  record_egg_production: 'production_records',
  record_milk_production: 'production_records',
  create_task: 'tasks',
  update_task_versioned: 'tasks',
};

interface FarmSyncContextValue {
  session: SessionContext;
  queueItems: StoredOfflineMutation[];
  pendingCount: number;
  conflictCount: number;
  isSyncing: boolean;
  simulatedOffline: boolean;
  setSimulatedOffline: (offline: boolean) => void;
  triggerSync: () => Promise<void>;
  submitMutation: (
    action: MutationActionName,
    payload: Record<string, unknown>,
    options?: {
      operationType?: 'create' | 'update' | 'delete';
      entityId?: string;
      baseVersion?: number;
      successMessage?: string;
    }
  ) => Promise<{ ok: boolean; queuedOffline?: boolean; warnings?: string[] }>;
}

const FarmSyncContext = React.createContext<FarmSyncContextValue | null>(null);

export function FarmSyncProvider({
  session,
  initialSnapshot,
  serverConflictCount = 0,
  children,
}: {
  session: SessionContext;
  initialSnapshot: WorkspaceSnapshot | null;
  serverConflictCount?: number;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const [queueItems, setQueueItems] = React.useState<StoredOfflineMutation[]>([]);
  const [isSyncing, setIsSyncing] = React.useState(false);
  const [simulatedOffline, setSimulatedOfflineState] = React.useState(() =>
    typeof window !== 'undefined'
      ? window.sessionStorage.getItem('ft_simulated_offline') === '1'
      : false
  );
  const syncingRef = React.useRef(false);

  const farmId = session.activeFarm?.id ?? '';
  const userId = session.user.id;

  const reloadQueue = React.useCallback(async () => {
    if (!farmId) return;
    try {
      const db = getOfflineDb();
      const rows = await db.offline_mutations
        .where('farm_id')
        .equals(farmId)
        .reverse()
        .sortBy('local_timestamp');
      setQueueItems(rows);
    } catch {
      // IndexedDB unavailable in non-browser context
    }
  }, [farmId]);

  const setSimulatedOffline = React.useCallback((val: boolean) => {
    setSimulatedOfflineState(val);
    if (typeof window !== 'undefined') {
      window.sessionStorage.setItem('ft_simulated_offline', val ? '1' : '0');
    }
  }, []);

  // Register PWA Service Worker & cache current farm snapshot in IndexedDB
  React.useEffect(() => {
    if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(() => {
        // Ignore SW registration failure in restricted frames
      });
    }
    const timer = window.setTimeout(() => {
      if (initialSnapshot && farmId && userId) {
        void cacheWorkspaceSnapshotLocally(userId, farmId, initialSnapshot);
      }
      void reloadQueue();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [initialSnapshot, farmId, userId, reloadQueue]);

  const triggerSync = React.useCallback(async () => {
    if (!farmId || syncingRef.current) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) return;
    if (simulatedOffline) {
      toast.warning('Simulasi Mode Offline sedang aktif. Matikan simulasi untuk menyinkronkan.');
      return;
    }

    const db = getOfflineDb();
    const candidates = await db.offline_mutations
      .where('farm_id')
      .equals(farmId)
      .filter((m) => m.sync_status === 'pending' || (m.sync_status === 'failed' && m.retry_count < 5))
      .sortBy('local_timestamp');

    if (candidates.length === 0) return;

    syncingRef.current = true;
    setIsSyncing(true);

    try {
      for (const item of candidates) {
        await db.offline_mutations.update(item.id, { sync_status: 'syncing' });
      }
      await reloadQueue();

      const res = await fetch('/api/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mutations: candidates }),
      });

      if (!res.ok) {
        throw new Error('Server gagal merespons sinkronisasi.');
      }

      const json = (await res.json()) as {
        results: Array<{
          id: string;
          sync_status: SyncStatus;
          server_timestamp: string;
          error_message: string | null;
          conflict?: { id: string };
        }>;
      };

      let syncedNow = 0;
      let conflictsNow = 0;

      for (const r of json.results) {
        const prev = candidates.find((c) => c.id === r.id);
        await db.offline_mutations.update(r.id, {
          sync_status: r.sync_status,
          server_timestamp: r.server_timestamp,
          error_message: r.error_message,
          conflict_id: r.conflict?.id ?? null,
          retry_count: r.sync_status === 'failed' ? (prev?.retry_count ?? 0) + 1 : prev?.retry_count ?? 0,
        });
        if (r.sync_status === 'synced') syncedNow += 1;
        if (r.sync_status === 'conflict') conflictsNow += 1;
      }

      await reloadQueue();

      if (syncedNow > 0) {
        toast.success(`${syncedNow} catatan offline berhasil disinkronkan ke database.`);
      }
      if (conflictsNow > 0) {
        toast.error(
          `Terdeteksi ${conflictsNow} konflik versi data! Buka Pengaturan > Database & Sinkronisasi untuk rekonsiliasi.`
        );
      }
      router.refresh();
    } catch (err) {
      for (const item of candidates) {
        await db.offline_mutations.update(item.id, {
          sync_status: 'failed',
          retry_count: item.retry_count + 1,
          error_message: err instanceof Error ? err.message : 'Gagal menghubungi server',
        });
      }
      await reloadQueue();
    } finally {
      syncingRef.current = false;
      setIsSyncing(false);
    }
  }, [farmId, simulatedOffline, reloadQueue, router]);

  // Bagian 16: Sinkronisasi otomatis saat online kembali, buka aplikasi, dan tab kembali aktif
  React.useEffect(() => {
    const initTimer = window.setTimeout(() => {
      void triggerSync();
    }, 50);
    const onOnline = () => void triggerSync();
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void triggerSync();
      }
    };
    window.addEventListener('online', onOnline);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearTimeout(initTimer);
      window.removeEventListener('online', onOnline);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [triggerSync]);

  const submitMutation = React.useCallback(
    async (
      action: MutationActionName,
      payload: Record<string, unknown>,
      options?: {
        operationType?: 'create' | 'update' | 'delete';
        entityId?: string;
        baseVersion?: number;
        successMessage?: string;
      }
    ): Promise<{ ok: boolean; queuedOffline?: boolean; warnings?: string[] }> => {
      const entityType = OFFLINE_ELIGIBLE_ACTIONS[action];
      const browserOffline =
        simulatedOffline || (typeof navigator !== 'undefined' && !navigator.onLine);

      if (browserOffline) {
        if (!entityType) {
          toast.error('Tindakan administrasi/keuangan ini memerlukan koneksi online aktif.');
          return { ok: false };
        }
        await enqueueOfflineMutation({
          userId,
          farmId,
          entityType,
          entityId: options?.entityId,
          operationType: options?.operationType ?? 'create',
          baseVersion: options?.baseVersion ?? 0,
          action,
          payload,
        });
        await reloadQueue();
        toast.info(
          'Mode Offline: Catatan disimpan di perangkat (IndexedDB) dan menunggu sinkronisasi.'
        );
        return { ok: true, queuedOffline: true };
      }

      try {
        const res = await fetch('/api/mutations', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action, payload }),
        });

        const json = (await res.json()) as {
          ok?: boolean;
          status?: string;
          error?: string;
          warnings?: string[];
        };

        if (res.status === 409) {
          toast.error(
            'Terdeteksi konflik versi data! Perubahan disimpan di daftar konflik untuk direkonsiliasi.'
          );
          router.refresh();
          return { ok: false };
        }

        if (!res.ok) {
          toast.error(json.error ?? 'Gagal menyimpan data.');
          return { ok: false };
        }

        if (json.warnings && json.warnings.length > 0) {
          toast.warning(json.warnings.join(' '));
        } else {
          toast.success(options?.successMessage ?? 'Data berhasil disimpan.');
        }

        router.refresh();
        return { ok: true, warnings: json.warnings };
      } catch {
        // Fallback ke antrean offline apabila request jaringan terputus tiba-tiba
        if (entityType) {
          await enqueueOfflineMutation({
            userId,
            farmId,
            entityType,
            entityId: options?.entityId,
            operationType: options?.operationType ?? 'create',
            baseVersion: options?.baseVersion ?? 0,
            action,
            payload,
          });
          await reloadQueue();
          toast.info(
            'Koneksi terputus: Catatan dialihkan ke antrean offline IndexedDB secara aman.'
          );
          return { ok: true, queuedOffline: true };
        }
        toast.error('Koneksi jaringan gagal. Periksa sambungan internet Anda.');
        return { ok: false };
      }
    },
    [simulatedOffline, userId, farmId, reloadQueue, router]
  );

  const pendingCount = queueItems.filter(
    (q) => q.sync_status === 'pending' || q.sync_status === 'syncing' || q.sync_status === 'failed'
  ).length;
  const localConflicts = queueItems.filter((q) => q.sync_status === 'conflict').length;
  const conflictCount = Math.max(serverConflictCount, localConflicts);

  return (
    <FarmSyncContext.Provider
      value={{
        session,
        queueItems,
        pendingCount,
        conflictCount,
        isSyncing,
        simulatedOffline,
        setSimulatedOffline,
        triggerSync,
        submitMutation,
      }}
    >
      {children}
    </FarmSyncContext.Provider>
  );
}

export function useFarmSync() {
  const ctx = React.useContext(FarmSyncContext);
  if (!ctx) {
    throw new Error('useFarmSync harus digunakan di dalam FarmSyncProvider');
  }
  return ctx;
}
