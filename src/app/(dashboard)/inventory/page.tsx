import { Suspense } from 'react';
import type { Metadata } from 'next';
import { loadPageWorkspace } from '@/lib/auth/workspace';
import { WorkspaceSetupView } from '@/components/layout/workspace-setup-view';
import { InventoryListView } from '@/features/inventory/inventory-views';
import { PageSkeleton } from '@/components/ui/states';

export const metadata: Metadata = {
  title: 'Manajemen Persediaan',
};

export default async function InventoryPage() {
  const { session, snapshot, errorMessage } = await loadPageWorkspace();
  if (!snapshot) {
    return <WorkspaceSetupView session={session} errorMessage={errorMessage} />;
  }
  return (
    <Suspense fallback={<PageSkeleton />}>
      <InventoryListView snapshot={snapshot} />
    </Suspense>
  );
}
