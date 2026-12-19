import type { Metadata } from 'next';
import { requirePageSession } from '@/lib/auth/session';
import { getFarmWorkspaceSnapshot } from '@/lib/db/repository';
import { DashboardAnalyticsView } from '@/features/dashboard/dashboard-view';

export const metadata: Metadata = {
  title: 'Dashboard Utama',
};

export default async function DashboardPage() {
  const session = await requirePageSession();
  const snapshot = await getFarmWorkspaceSnapshot(session.user.id, session.activeFarm!.id);
  return <DashboardAnalyticsView snapshot={snapshot} />;
}
