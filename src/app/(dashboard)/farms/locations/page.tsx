import type { Metadata } from 'next';
import { requirePageSession } from '@/lib/auth/session';
import { getFarmWorkspaceSnapshot } from '@/lib/db/repository';
import { FarmLocationsView } from '@/features/farms/farm-views';

export const metadata: Metadata = {
  title: 'Lokasi Peternakan',
};

export default async function FarmLocationsPage() {
  const session = await requirePageSession();
  const snapshot = await getFarmWorkspaceSnapshot(session.user.id, session.activeFarm!.id);
  return <FarmLocationsView snapshot={snapshot} />;
}
