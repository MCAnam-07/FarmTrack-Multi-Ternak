import type { Metadata } from 'next';
import { loadPageWorkspace } from '@/lib/auth/workspace';
import { WorkspaceSetupView } from '@/components/layout/workspace-setup-view';
import { AuditLogsView } from '@/features/settings/settings-views';

export const metadata: Metadata = { title: 'Riwayat Aktivitas (Audit Log)' };

export default async function SettingsAuditLogsPage() {
  const { session, snapshot, errorMessage } = await loadPageWorkspace();
  if (!snapshot) {
    return <WorkspaceSetupView session={session} errorMessage={errorMessage} />;
  }
  return <AuditLogsView snapshot={snapshot} />;
}
