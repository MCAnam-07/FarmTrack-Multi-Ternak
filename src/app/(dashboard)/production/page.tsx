import type { Metadata } from 'next';
import { loadPageWorkspace } from '@/lib/auth/workspace';
import { WorkspaceSetupView } from '@/components/layout/workspace-setup-view';
import { ProductionManagementView } from '@/features/production/production-views';

export const metadata: Metadata = {
  title: 'Manajemen Produksi Telur & Susu',
};

export default async function ProductionPage() {
  const { session, snapshot, errorMessage } = await loadPageWorkspace();
  if (!snapshot) {
    return <WorkspaceSetupView session={session} errorMessage={errorMessage} />;
  }
  return <ProductionManagementView snapshot={snapshot} />;
}
