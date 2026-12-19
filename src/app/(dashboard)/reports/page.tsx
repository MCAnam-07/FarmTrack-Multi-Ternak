import { Suspense } from 'react';
import type { Metadata } from 'next';
import { requirePageSession } from '@/lib/auth/session';
import { getFarmWorkspaceSnapshot } from '@/lib/db/repository';
import { ReportsCenterView } from '@/features/reports/reports-view';
import { PageSkeleton } from '@/components/ui/states';

export const metadata: Metadata = {
  title: 'Laporan & Ekspor Data',
};

export default async function ReportsPage() {
  const session = await requirePageSession();
  const snapshot = await getFarmWorkspaceSnapshot(session.user.id, session.activeFarm!.id);
  return (
    <Suspense fallback={<PageSkeleton />}>
      <ReportsCenterView snapshot={snapshot} />
    </Suspense>
  );
}
