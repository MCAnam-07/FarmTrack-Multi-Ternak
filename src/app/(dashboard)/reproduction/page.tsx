import type { Metadata } from 'next';
import { requirePageSession } from '@/lib/auth/session';
import { getFarmWorkspaceSnapshot } from '@/lib/db/repository';
import { ReproductionManagementView } from '@/features/reproduction/reproduction-views';

export const metadata: Metadata = {
  title: 'Manajemen Reproduksi',
};

export default async function ReproductionPage() {
  const session = await requirePageSession();
  const snapshot = await getFarmWorkspaceSnapshot(session.user.id, session.activeFarm!.id);
  return <ReproductionManagementView snapshot={snapshot} />;
}
