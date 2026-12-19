import type { Metadata } from 'next';
import { requirePageSession } from '@/lib/auth/session';
import { getFarmWorkspaceSnapshot } from '@/lib/db/repository';
import { PoultryListView } from '@/features/poultry/poultry-views';

export const metadata: Metadata = {
  title: 'Modul Unggas (Avian)',
};

export default async function PoultryPage() {
  const session = await requirePageSession();
  const snapshot = await getFarmWorkspaceSnapshot(session.user.id, session.activeFarm!.id);
  return <PoultryListView snapshot={snapshot} />;
}
