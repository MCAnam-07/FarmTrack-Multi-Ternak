import { Suspense } from 'react';
import type { Metadata } from 'next';
import { loadPageWorkspace } from '@/lib/auth/workspace';
import { WorkspaceSetupView } from '@/components/layout/workspace-setup-view';
import { FinanceTransactionsView } from '@/features/finance/finance-views';
import { PageSkeleton } from '@/components/ui/states';

export const metadata: Metadata = {
  title: 'Keuangan & Biaya Produksi',
};

export default async function FinancePage() {
  const { session, snapshot, errorMessage } = await loadPageWorkspace();
  if (!snapshot) {
    return <WorkspaceSetupView session={session} errorMessage={errorMessage} />;
  }
  return (
    <Suspense fallback={<PageSkeleton />}>
      <FinanceTransactionsView snapshot={snapshot} />
    </Suspense>
  );
}
