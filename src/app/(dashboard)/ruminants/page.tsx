import type { Metadata } from 'next';
import { loadPageWorkspace } from '@/lib/auth/workspace';
import { WorkspaceSetupView } from '@/components/layout/workspace-setup-view';
import { RuminantListView } from '@/features/ruminants/ruminant-views';

export const metadata: Metadata = {
  title: 'Modul Ruminansia',
};

export default async function RuminantsPage() {
  const { session, snapshot, errorMessage } = await loadPageWorkspace();
  if (!snapshot) {
    return <WorkspaceSetupView session={session} errorMessage={errorMessage} />;
  }
  return <RuminantListView snapshot={snapshot} />;
}
