import type { Metadata } from 'next';
import { requirePageSession } from '@/lib/auth/session';
import { getFarmWorkspaceSnapshot } from '@/lib/db/repository';
import { HppAnalysisView } from '@/features/finance/finance-views';

export const metadata: Metadata = {
  title: 'Harga Pokok Produksi (HPP)',
};

export default async function FinanceHppPage() {
  const session = await requirePageSession();
  const snapshot = await getFarmWorkspaceSnapshot(session.user.id, session.activeFarm!.id);
  return <HppAnalysisView snapshot={snapshot} />;
}
