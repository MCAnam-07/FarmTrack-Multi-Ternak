import type { Metadata } from 'next';
import { loadPageWorkspace } from '@/lib/auth/workspace';
import { WorkspaceSetupView } from '@/components/layout/workspace-setup-view';
import { FarmSettingsView } from '@/features/settings/settings-views';

export const metadata: Metadata = { title: 'Pengaturan Peternakan' };

export default async function SettingsFarmPage() {
  const { session, snapshot, errorMessage } = await loadPageWorkspace();
  if (!snapshot) {
    return <WorkspaceSetupView session={session} errorMessage={errorMessage} />;
  }
  return <FarmSettingsView snapshot={snapshot} />;
}
