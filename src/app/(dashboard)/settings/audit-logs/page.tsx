import type { Metadata } from 'next';
import { requirePageSession } from '@/lib/auth/session';
import { getFarmWorkspaceSnapshot } from '@/lib/db/repository';
import { AuditLogsView } from '@/features/settings/settings-views';

export const metadata: Metadata = { title: 'Riwayat Aktivitas (Audit Log)' };

export default async function SettingsAuditLogsPage() {
  const session = await requirePageSession();
  const snapshot = await getFarmWorkspaceSnapshot(session.user.id, session.activeFarm!.id);
  return <AuditLogsView snapshot={snapshot} />;
}
