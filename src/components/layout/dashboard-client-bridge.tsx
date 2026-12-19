'use client';

import * as React from 'react';
import { AppShell, type NotificationPreview } from '@/components/layout/app-shell';
import { FarmSyncProvider, useFarmSync } from '@/hooks/use-farm-sync';
import type { WorkspaceSnapshot } from '@/lib/db/repository';
import type { SessionContext } from '@/types/domain';

function ConnectedShell({
  notifications,
  children,
}: {
  notifications: NotificationPreview[];
  children: React.ReactNode;
}) {
  const { session, pendingCount, conflictCount, isSyncing, triggerSync } = useFarmSync();

  return (
    <AppShell
      session={session}
      notifications={notifications}
      pendingSyncCount={pendingCount}
      conflictCount={conflictCount}
      isSyncing={isSyncing}
      onTriggerSync={() => void triggerSync()}
    >
      {children}
    </AppShell>
  );
}

export function DashboardClientBridge({
  session,
  snapshot,
  children,
}: {
  session: SessionContext;
  snapshot: WorkspaceSnapshot | null;
  children: React.ReactNode;
}) {
  const notifications = ((snapshot?.notifications ?? []) as unknown as NotificationPreview[]).slice(
    0,
    12
  );
  const unresolvedServerConflicts = (snapshot?.syncConflicts ?? []).filter(
    (c) => c.resolution_status === 'unresolved'
  ).length;

  return (
    <FarmSyncProvider
      session={session}
      initialSnapshot={snapshot}
      serverConflictCount={unresolvedServerConflicts}
    >
      <ConnectedShell notifications={notifications}>{children}</ConnectedShell>
    </FarmSyncProvider>
  );
}
