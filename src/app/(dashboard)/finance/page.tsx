import { Suspense } from 'react';
import type { Metadata } from 'next';
import { requirePageSession } from '@/lib/auth/session';
import { getFarmWorkspaceSnapshot } from '@/lib/db/repository';
import { FinanceTransactionsView } from '@/features/finance/finance-views';
import { PageSkeleton } from '@/components/ui/states';

export const metadata: Metadata = {
  title: 'Keuangan & Biaya Produksi',
};

export default async function FinancePage() {
  const session = await requirePageSession();
  const snapshot = await getFarmWorkspaceSnapshot(session.user.id, session.activeFarm!.id);
  return (
    <Suspense fallback={<PageSkeleton />}>
      <FinanceTransactionsView snapshot={snapshot} />
    </Suspense>
  );
}
