import { Suspense } from 'react';
import type { Metadata } from 'next';
import { loadPageWorkspace } from '@/lib/auth/workspace';
import { WorkspaceSetupView } from '@/components/layout/workspace-setup-view';
import { ReportsCenterView } from '@/features/reports/reports-view';
import { PageSkeleton } from '@/components/ui/states';

export const metadata: Metadata = {
  title: 'Laporan & Ekspor Data',
};

export default async function ReportsPage() {
  const { session, snapshot, errorMessage } = await loadPageWorkspace();
  if (!snapshot) {
    return <WorkspaceSetupView session={session} errorMessage={errorMessage} />;
  }
  return (
    <Suspense fallback={<PageSkeleton />}>
      <ReportsCenterView snapshot={snapshot} />
    </Suspense>
  );
}
