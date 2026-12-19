import type { Metadata } from 'next';
import { loadPageWorkspace } from '@/lib/auth/workspace';
import { WorkspaceSetupView } from '@/components/layout/workspace-setup-view';
import { ReproductionManagementView } from '@/features/reproduction/reproduction-views';

export const metadata: Metadata = {
  title: 'Manajemen Reproduksi',
};

export default async function ReproductionPage() {
  const { session, snapshot, errorMessage } = await loadPageWorkspace();
  if (!snapshot) {
    return <WorkspaceSetupView session={session} errorMessage={errorMessage} />;
  }
  return <ReproductionManagementView snapshot={snapshot} />;
}
