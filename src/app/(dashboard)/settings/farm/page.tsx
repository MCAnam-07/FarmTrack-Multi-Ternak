import type { Metadata } from 'next';
import { requirePageSession } from '@/lib/auth/session';
import { getFarmWorkspaceSnapshot } from '@/lib/db/repository';
import { FarmSettingsView } from '@/features/settings/settings-views';

export const metadata: Metadata = { title: 'Pengaturan Peternakan' };

export default async function SettingsFarmPage() {
  const session = await requirePageSession();
  const snapshot = await getFarmWorkspaceSnapshot(session.user.id, session.activeFarm!.id);
  return <FarmSettingsView snapshot={snapshot} />;
}
