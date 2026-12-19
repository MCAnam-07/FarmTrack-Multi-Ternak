import type { Metadata } from 'next';
import { loadPageWorkspace } from '@/lib/auth/workspace';
import { WorkspaceSetupView } from '@/components/layout/workspace-setup-view';
import { UsersManagementView } from '@/features/settings/settings-views';

export const metadata: Metadata = { title: 'Manajemen Pengguna' };

export default async function SettingsUsersPage() {
  const { session, snapshot, errorMessage } = await loadPageWorkspace();
  if (!snapshot) {
    return <WorkspaceSetupView session={session} errorMessage={errorMessage} />;
  }
  return <UsersManagementView snapshot={snapshot} />;
}
