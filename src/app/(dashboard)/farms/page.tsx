import type { Metadata } from 'next';
import { requirePageSession } from '@/lib/auth/session';
import { getFarmWorkspaceSnapshot } from '@/lib/db/repository';
import { FarmProfileView } from '@/features/farms/farm-views';

export const metadata: Metadata = {
  title: 'Profil Peternakan',
};

export default async function FarmsPage() {
  const session = await requirePageSession();
  const snapshot = await getFarmWorkspaceSnapshot(session.user.id, session.activeFarm!.id);
  return <FarmProfileView snapshot={snapshot} />;
}
