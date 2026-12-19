import * as React from 'react';
import { requirePageSession } from '@/lib/auth/session';
import { getFarmWorkspaceSnapshot } from '@/lib/db/repository';
import { DashboardClientBridge } from '@/components/layout/dashboard-client-bridge';

export const dynamic = 'force-dynamic';

export default async function DashboardGroupLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await requirePageSession();
  const snapshot = session.activeFarm
    ? await getFarmWorkspaceSnapshot(session.user.id, session.activeFarm.id)
    : null;

  return (
    <DashboardClientBridge session={session} snapshot={snapshot}>
      {children}
    </DashboardClientBridge>
  );
}
