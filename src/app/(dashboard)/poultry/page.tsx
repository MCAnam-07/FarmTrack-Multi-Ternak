import type { Metadata } from 'next';
import { loadPageWorkspace } from '@/lib/auth/workspace';
import { WorkspaceSetupView } from '@/components/layout/workspace-setup-view';
import { PoultryListView } from '@/features/poultry/poultry-views';

export const metadata: Metadata = {
  title: 'Modul Unggas (Avian)',
};

export default async function PoultryPage() {
  const { session, snapshot, errorMessage } = await loadPageWorkspace();
  if (!snapshot) {
    return <WorkspaceSetupView session={session} errorMessage={errorMessage} />;
  }
  return <PoultryListView snapshot={snapshot} />;
}
