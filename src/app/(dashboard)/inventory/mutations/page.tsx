import type { Metadata } from 'next';
import { requirePageSession } from '@/lib/auth/session';
import { getFarmWorkspaceSnapshot } from '@/lib/db/repository';
import { InventoryMutationsLedgerView } from '@/features/inventory/inventory-views';

export const metadata: Metadata = {
  title: 'Ledger Mutasi Stok',
};

export default async function InventoryMutationsPage() {
  const session = await requirePageSession();
  const snapshot = await getFarmWorkspaceSnapshot(session.user.id, session.activeFarm!.id);
  return <InventoryMutationsLedgerView snapshot={snapshot} />;
}
