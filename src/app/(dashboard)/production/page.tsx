import type { Metadata } from 'next';
import { requirePageSession } from '@/lib/auth/session';
import { getFarmWorkspaceSnapshot } from '@/lib/db/repository';
import { ProductionManagementView } from '@/features/production/production-views';

export const metadata: Metadata = {
  title: 'Manajemen Produksi Telur & Susu',
};

export default async function ProductionPage() {
  const session = await requirePageSession();
  const snapshot = await getFarmWorkspaceSnapshot(session.user.id, session.activeFarm!.id);
  return <ProductionManagementView snapshot={snapshot} />;
}
