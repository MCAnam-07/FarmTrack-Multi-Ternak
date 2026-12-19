import type { Metadata } from 'next';
import { requirePageSession } from '@/lib/auth/session';
import { getFarmWorkspaceSnapshot } from '@/lib/db/repository';
import { HealthManagementView } from '@/features/health/health-views';

export const metadata: Metadata = {
  title: 'Manajemen Kesehatan & Vaksinasi',
};

export default async function HealthPage() {
  const session = await requirePageSession();
  const snapshot = await getFarmWorkspaceSnapshot(session.user.id, session.activeFarm!.id);
  return <HealthManagementView snapshot={snapshot} />;
}
