import type { Metadata } from 'next';
import { requirePageSession } from '@/lib/auth/session';
import { getFarmWorkspaceSnapshot } from '@/lib/db/repository';
import { PoultryBatchDetailView } from '@/features/poultry/poultry-views';

export const metadata: Metadata = {
  title: 'Detail Batch Unggas',
};

export default async function PoultryBatchDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const session = await requirePageSession();
  const snapshot = await getFarmWorkspaceSnapshot(session.user.id, session.activeFarm!.id);
  return <PoultryBatchDetailView snapshot={snapshot} groupId={id} />;
}
