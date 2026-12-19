import type { Metadata } from 'next';
import { loadPageWorkspace } from '@/lib/auth/workspace';
import { WorkspaceSetupView } from '@/components/layout/workspace-setup-view';
import { FeedingManagementView } from '@/features/feeding/feeding-views';

export const metadata: Metadata = {
  title: 'Manajemen Pakan & Formulasi Ransum',
};

export default async function FeedPage() {
  const { session, snapshot, errorMessage } = await loadPageWorkspace();
  if (!snapshot) {
    return <WorkspaceSetupView session={session} errorMessage={errorMessage} />;
  }
  return <FeedingManagementView snapshot={snapshot} />;
}
