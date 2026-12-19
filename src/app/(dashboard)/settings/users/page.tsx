import type { Metadata } from 'next';
import { requirePageSession } from '@/lib/auth/session';
import { getFarmWorkspaceSnapshot } from '@/lib/db/repository';
import { UsersManagementView } from '@/features/settings/settings-views';

export const metadata: Metadata = { title: 'Manajemen Pengguna' };

export default async function SettingsUsersPage() {
  const session = await requirePageSession();
  const snapshot = await getFarmWorkspaceSnapshot(session.user.id, session.activeFarm!.id);
  return <UsersManagementView snapshot={snapshot} />;
}
