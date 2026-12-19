import { Suspense } from 'react';
import type { Metadata } from 'next';
import { loadPageWorkspace } from '@/lib/auth/workspace';
import { WorkspaceSetupView } from '@/components/layout/workspace-setup-view';
import { RemindersCalendarView } from '@/features/reminders/reminders-views';
import { PageSkeleton } from '@/components/ui/states';

export const metadata: Metadata = {
  title: 'Jadwal dan Pengingat',
};

export default async function RemindersPage() {
  const { session, snapshot, errorMessage } = await loadPageWorkspace();
  if (!snapshot) {
    return <WorkspaceSetupView session={session} errorMessage={errorMessage} />;
  }
  return (
    <Suspense fallback={<PageSkeleton />}>
      <RemindersCalendarView snapshot={snapshot} />
    </Suspense>
  );
}
