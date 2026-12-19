import type { Metadata } from 'next';
import { loadPageWorkspace } from '@/lib/auth/workspace';
import { WorkspaceSetupView } from '@/components/layout/workspace-setup-view';
import { InventoryMutationsLedgerView } from '@/features/inventory/inventory-views';

export const metadata: Metadata = {
  title: 'Ledger Mutasi Stok',
};

export default async function InventoryMutationsPage() {
  const { session, snapshot, errorMessage } = await loadPageWorkspace();
  if (!snapshot) {
    return <WorkspaceSetupView session={session} errorMessage={errorMessage} />;
  }
  return <InventoryMutationsLedgerView snapshot={snapshot} />;
}
