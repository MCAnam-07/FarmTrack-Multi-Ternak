import { Suspense } from 'react';
import type { Metadata } from 'next';
import { requirePageSession } from '@/lib/auth/session';
import { getFarmWorkspaceSnapshot } from '@/lib/db/repository';
import { InventoryListView } from '@/features/inventory/inventory-views';
import { PageSkeleton } from '@/components/ui/states';

export const metadata: Metadata = {
  title: 'Manajemen Persediaan',
};

export default async function InventoryPage() {
  const session = await requirePageSession();
  const snapshot = await getFarmWorkspaceSnapshot(session.user.id, session.activeFarm!.id);
  return (
    <Suspense fallback={<PageSkeleton />}>
      <InventoryListView snapshot={snapshot} />
    </Suspense>
  );
}
