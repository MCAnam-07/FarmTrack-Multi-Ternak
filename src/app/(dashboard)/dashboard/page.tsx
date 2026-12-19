import type { Metadata } from 'next';
import { loadPageWorkspace } from '@/lib/auth/workspace';
import { WorkspaceSetupView } from '@/components/layout/workspace-setup-view';
import { DashboardAnalyticsView } from '@/features/dashboard/dashboard-view';

export const metadata: Metadata = {
  title: 'Dashboard Utama',
};

export default async function DashboardPage() {
  const { session, snapshot, errorMessage } = await loadPageWorkspace();
  if (!snapshot) {
    return <WorkspaceSetupView session={session} errorMessage={errorMessage} />;
  }
  return <DashboardAnalyticsView snapshot={snapshot} />;
}
