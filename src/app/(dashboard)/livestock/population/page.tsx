import type { Metadata } from 'next';
import { requirePageSession } from '@/lib/auth/session';
import { getFarmWorkspaceSnapshot } from '@/lib/db/repository';
import { PopulationEventsView } from '@/features/operations/population-weighing-views';

export const metadata: Metadata = {
  title: 'Pencatatan Populasi & Mutasi Kandang',
};

export default async function PopulationPage() {
  const session = await requirePageSession();
  const snapshot = await getFarmWorkspaceSnapshot(session.user.id, session.activeFarm!.id);
  return <PopulationEventsView snapshot={snapshot} />;
}
