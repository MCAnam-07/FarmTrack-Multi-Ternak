import type { Metadata } from 'next';
import { loadPageWorkspace } from '@/lib/auth/workspace';
import { WorkspaceSetupView } from '@/components/layout/workspace-setup-view';
import { HppAnalysisView } from '@/features/finance/finance-views';

export const metadata: Metadata = {
  title: 'Harga Pokok Produksi (HPP)',
};

export default async function FinanceHppPage() {
  const { session, snapshot, errorMessage } = await loadPageWorkspace();
  if (!snapshot) {
    return <WorkspaceSetupView session={session} errorMessage={errorMessage} />;
  }
  return <HppAnalysisView snapshot={snapshot} />;
}
