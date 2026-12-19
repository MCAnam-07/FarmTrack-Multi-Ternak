import type { Metadata } from 'next';
import { loadPageWorkspace } from '@/lib/auth/workspace';
import { WorkspaceSetupView } from '@/components/layout/workspace-setup-view';
import { DatabaseSyncSettingsView } from '@/features/settings/settings-views';

export const metadata: Metadata = { title: 'Database dan Sinkronisasi' };

export default async function SettingsSyncPage() {
  const { session, snapshot, errorMessage } = await loadPageWorkspace();
  if (!snapshot) {
    return <WorkspaceSetupView session={session} errorMessage={errorMessage} />;
  }
  return <DatabaseSyncSettingsView snapshot={snapshot} />;
}
