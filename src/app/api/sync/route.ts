import { NextResponse } from 'next/server';
import { requireApiSession } from '@/lib/auth/session';
import { applyDomainMutation, type MutationActionName } from '@/lib/db/repository';
import type { SyncConflictRecord, SyncStatus } from '@/types/domain';

interface IncomingOfflineItem {
  id: string;
  idempotency_key: string;
  local_timestamp: string;
  farm_id: string;
  entity_type: string;
  entity_id: string;
  operation_type: 'create' | 'update' | 'delete';
  base_version: number;
  action: MutationActionName;
  payload: Record<string, unknown>;
}

export async function POST(request: Request) {
  try {
    const { session, farmId, role } = await requireApiSession('ops.write');
    const body = (await request.json()) as { mutations?: IncomingOfflineItem[] };
    const items = body.mutations ?? [];

    const results: Array<{
      id: string;
      sync_status: SyncStatus;
      server_timestamp: string;
      error_message: string | null;
      conflict?: SyncConflictRecord;
    }> = [];

    for (const item of items) {
      const serverTimestamp = new Date().toISOString();

      // Pastikan item offline hanya dapat disinkronkan ke peternakan aktif tempat pengguna berwenang
      if (item.farm_id !== farmId) {
        results.push({
          id: item.id,
          sync_status: 'failed',
          server_timestamp: serverTimestamp,
          error_message: 'Item offline milik peternakan berbeda; ganti peternakan aktif terlebih dahulu.',
        });
        continue;
      }

      try {
        const res = await applyDomainMutation({
          userId: session.user.id,
          actorName: session.user.full_name,
          farmId,
          role,
          action: item.action,
          backendMode: session.backendMode,
          payload: {
            ...item.payload,
            idempotency_key: item.idempotency_key,
            base_version: item.base_version,
            mutation_id: item.id,
            client_timestamp: item.local_timestamp,
          },
        });

        if (res.status === 'conflict') {
          results.push({
            id: item.id,
            sync_status: 'conflict',
            server_timestamp: serverTimestamp,
            error_message:
              'Terdeteksi konflik versi data di server. Rekonsiliasi manual diperlukan.',
            conflict: res.conflict,
          });
        } else {
          results.push({
            id: item.id,
            sync_status: 'synced',
            server_timestamp: serverTimestamp,
            error_message: null,
          });
        }
      } catch (err) {
        results.push({
          id: item.id,
          sync_status: 'failed',
          server_timestamp: serverTimestamp,
          error_message: err instanceof Error ? err.message : 'Gagal menyinkronkan catatan.',
        });
      }
    }

    return NextResponse.json(
      { ok: true, results },
      { headers: { 'Cache-Control': 'private, no-store' } }
    );
  } catch (err) {
    const status = (err as Error & { statusCode?: number }).statusCode ?? 500;
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Gagal memproses antrean sinkronisasi.' },
      { status }
    );
  }
}
