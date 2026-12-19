import type { Metadata } from 'next';
import { requirePageSession } from '@/lib/auth/session';
import { getFarmWorkspaceSnapshot } from '@/lib/db/repository';
import { HousingUnitsView } from '@/features/farms/farm-views';

export const metadata: Metadata = {
  title: 'Kandang dan Unit Pemeliharaan',
};

export default async function FarmHousingPage() {
  const session = await requirePageSession();
  const snapshot = await getFarmWorkspaceSnapshot(session.user.id, session.activeFarm!.id);
  return <HousingUnitsView snapshot={snapshot} />;
}
