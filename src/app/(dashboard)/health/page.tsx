import type { Metadata } from 'next';
import { loadPageWorkspace } from '@/lib/auth/workspace';
import { WorkspaceSetupView } from '@/components/layout/workspace-setup-view';
import { HealthManagementView } from '@/features/health/health-views';

export const metadata: Metadata = {
  title: 'Manajemen Kesehatan & Vaksinasi',
};

export default async function HealthPage() {
  const { session, snapshot, errorMessage } = await loadPageWorkspace();
  if (!snapshot) {
    return <WorkspaceSetupView session={session} errorMessage={errorMessage} />;
  }
  return <HealthManagementView snapshot={snapshot} />;
}
