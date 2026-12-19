import type { Metadata } from 'next';
import { requirePageSession } from '@/lib/auth/session';
import { getFarmWorkspaceSnapshot } from '@/lib/db/repository';
import { MonogastricListView } from '@/features/monogastrics/monogastric-views';

export const metadata: Metadata = {
  title: 'Modul Monogastrik Non-Unggas',
};

export default async function MonogastricsPage() {
  const session = await requirePageSession();
  const snapshot = await getFarmWorkspaceSnapshot(session.user.id, session.activeFarm!.id);
  return <MonogastricListView snapshot={snapshot} />;
}
