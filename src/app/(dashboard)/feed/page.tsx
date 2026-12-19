import type { Metadata } from 'next';
import { requirePageSession } from '@/lib/auth/session';
import { getFarmWorkspaceSnapshot } from '@/lib/db/repository';
import { FeedingManagementView } from '@/features/feeding/feeding-views';

export const metadata: Metadata = {
  title: 'Manajemen Pakan & Formulasi Ransum',
};

export default async function FeedPage() {
  const session = await requirePageSession();
  const snapshot = await getFarmWorkspaceSnapshot(session.user.id, session.activeFarm!.id);
  return <FeedingManagementView snapshot={snapshot} />;
}
