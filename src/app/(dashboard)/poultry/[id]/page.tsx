import type { Metadata } from 'next';
import { loadPageWorkspace } from '@/lib/auth/workspace';
import { WorkspaceSetupView } from '@/components/layout/workspace-setup-view';
import { PoultryBatchDetailView } from '@/features/poultry/poultry-views';

export const metadata: Metadata = {
  title: 'Detail Batch Unggas',
};

export default async function PoultryBatchDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { session, snapshot, errorMessage } = await loadPageWorkspace();
  if (!snapshot) {
    return <WorkspaceSetupView session={session} errorMessage={errorMessage} />;
  }
  return <PoultryBatchDetailView snapshot={snapshot} groupId={id} />;
}
