import type { Metadata } from 'next';
import { loadPageWorkspace } from '@/lib/auth/workspace';
import { WorkspaceSetupView } from '@/components/layout/workspace-setup-view';
import { AllLivestockView } from '@/features/livestock/all-livestock-view';

export const metadata: Metadata = {
  title: 'Semua Data Ternak',
};

export default async function LivestockPage() {
  const { session, snapshot, errorMessage } = await loadPageWorkspace();
  if (!snapshot) {
    return <WorkspaceSetupView session={session} errorMessage={errorMessage} />;
  }
  return <AllLivestockView snapshot={snapshot} />;
}
