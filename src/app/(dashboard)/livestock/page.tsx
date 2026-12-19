import type { Metadata } from 'next';
import { requirePageSession } from '@/lib/auth/session';
import { getFarmWorkspaceSnapshot } from '@/lib/db/repository';
import { AllLivestockView } from '@/features/livestock/all-livestock-view';

export const metadata: Metadata = {
  title: 'Semua Data Ternak',
};

export default async function LivestockPage() {
  const session = await requirePageSession();
  const snapshot = await getFarmWorkspaceSnapshot(session.user.id, session.activeFarm!.id);
  return <AllLivestockView snapshot={snapshot} />;
}
