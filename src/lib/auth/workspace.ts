import { cache } from 'react';
import { requirePageSession } from '@/lib/auth/session';
import { getFarmWorkspaceSnapshot, type WorkspaceSnapshot } from '@/lib/db/repository';
import type { SessionContext } from '@/types/domain';

export interface SafePageWorkspace {
  session: SessionContext;
  snapshot: WorkspaceSnapshot | null;
  errorMessage: string | null;
}

/**
 * Memuat sesi halaman dan snapshot database peternakan aktif secara aman (deduplikasi per request via React.cache).
 * Tidak pernah melempar TypeError ketika `activeFarm` bernilai `null` atau ketika skema Supabase Cloud belum dimigrasi.
 */
export const loadPageWorkspace = cache(async (): Promise<SafePageWorkspace> => {
  const session = await requirePageSession();

  if (!session.activeFarm) {
    return {
      session,
      snapshot: null,
      errorMessage:
        session.setupIssue?.detail ??
        'Akun Anda belum terhubung dengan unit peternakan aktif.',
    };
  }

  try {
    const snapshot = await getFarmWorkspaceSnapshot(session.user.id, session.activeFarm.id, {
      backendMode: session.backendMode,
    });
    return {
      session,
      snapshot,
      errorMessage: null,
    };
  } catch (err) {
    return {
      session,
      snapshot: null,
      errorMessage:
        err instanceof Error
          ? err.message
          : 'Gagal memuat data workspace peternakan dari database.',
    };
  }
});
