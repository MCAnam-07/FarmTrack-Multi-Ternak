import type { Metadata } from 'next';
import { requirePageSession } from '@/lib/auth/session';
import { getFarmWorkspaceSnapshot } from '@/lib/db/repository';
import { WeighingRecordsView } from '@/features/operations/population-weighing-views';

export const metadata: Metadata = {
  title: 'Penimbangan & Pertumbuhan',
};

export default async function WeighingPage() {
  const session = await requirePageSession();
  const snapshot = await getFarmWorkspaceSnapshot(session.user.id, session.activeFarm!.id);
  return <WeighingRecordsView snapshot={snapshot} />;
}
