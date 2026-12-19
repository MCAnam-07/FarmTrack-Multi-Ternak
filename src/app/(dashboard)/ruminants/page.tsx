import type { Metadata } from 'next';
import { requirePageSession } from '@/lib/auth/session';
import { getFarmWorkspaceSnapshot } from '@/lib/db/repository';
import { RuminantListView } from '@/features/ruminants/ruminant-views';

export const metadata: Metadata = {
  title: 'Modul Ruminansia',
};

export default async function RuminantsPage() {
  const session = await requirePageSession();
  const snapshot = await getFarmWorkspaceSnapshot(session.user.id, session.activeFarm!.id);
  return <RuminantListView snapshot={snapshot} />;
}
