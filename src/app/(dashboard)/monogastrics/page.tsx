import type { Metadata } from 'next';
import { loadPageWorkspace } from '@/lib/auth/workspace';
import { WorkspaceSetupView } from '@/components/layout/workspace-setup-view';
import { MonogastricListView } from '@/features/monogastrics/monogastric-views';

export const metadata: Metadata = {
  title: 'Modul Monogastrik Non-Unggas',
};

export default async function MonogastricsPage() {
  const { session, snapshot, errorMessage } = await loadPageWorkspace();
  if (!snapshot) {
    return <WorkspaceSetupView session={session} errorMessage={errorMessage} />;
  }
  return <MonogastricListView snapshot={snapshot} />;
}
