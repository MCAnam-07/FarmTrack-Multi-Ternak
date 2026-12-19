import type { Metadata } from 'next';
import { requirePageSession } from '@/lib/auth/session';
import { getFarmWorkspaceSnapshot } from '@/lib/db/repository';
import { DatabaseSyncSettingsView } from '@/features/settings/settings-views';

export const metadata: Metadata = { title: 'Database dan Sinkronisasi' };

export default async function SettingsSyncPage() {
  const session = await requirePageSession();
  const snapshot = await getFarmWorkspaceSnapshot(session.user.id, session.activeFarm!.id);
  return <DatabaseSyncSettingsView snapshot={snapshot} />;
}
