import * as React from 'react';
import { loadPageWorkspace } from '@/lib/auth/workspace';
import { DashboardClientBridge } from '@/components/layout/dashboard-client-bridge';

export const dynamic = 'force-dynamic';

export default async function DashboardGroupLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { session, snapshot } = await loadPageWorkspace();

  return (
    <DashboardClientBridge session={session} snapshot={snapshot}>
      {children}
    </DashboardClientBridge>
  );
}
