import type { Metadata } from 'next';
import { loadPageWorkspace } from '@/lib/auth/workspace';
import { WorkspaceSetupView } from '@/components/layout/workspace-setup-view';
import { PopulationEventsView } from '@/features/operations/population-weighing-views';

export const metadata: Metadata = {
  title: 'Pencatatan Populasi & Mutasi Kandang',
};

export default async function PopulationPage() {
  const { session, snapshot, errorMessage } = await loadPageWorkspace();
  if (!snapshot) {
    return <WorkspaceSetupView session={session} errorMessage={errorMessage} />;
  }
  return <PopulationEventsView snapshot={snapshot} />;
}
