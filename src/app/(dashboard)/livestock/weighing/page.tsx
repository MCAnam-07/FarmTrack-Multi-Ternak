import type { Metadata } from 'next';
import { loadPageWorkspace } from '@/lib/auth/workspace';
import { WorkspaceSetupView } from '@/components/layout/workspace-setup-view';
import { WeighingRecordsView } from '@/features/operations/population-weighing-views';

export const metadata: Metadata = {
  title: 'Penimbangan & Pertumbuhan',
};

export default async function WeighingPage() {
  const { session, snapshot, errorMessage } = await loadPageWorkspace();
  if (!snapshot) {
    return <WorkspaceSetupView session={session} errorMessage={errorMessage} />;
  }
  return <WeighingRecordsView snapshot={snapshot} />;
}
