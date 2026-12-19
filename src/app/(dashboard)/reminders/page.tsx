import { Suspense } from 'react';
import type { Metadata } from 'next';
import { requirePageSession } from '@/lib/auth/session';
import { getFarmWorkspaceSnapshot } from '@/lib/db/repository';
import { RemindersCalendarView } from '@/features/reminders/reminders-views';
import { PageSkeleton } from '@/components/ui/states';

export const metadata: Metadata = {
  title: 'Jadwal dan Pengingat',
};

export default async function RemindersPage() {
  const session = await requirePageSession();
  const snapshot = await getFarmWorkspaceSnapshot(session.user.id, session.activeFarm!.id);
  return (
    <Suspense fallback={<PageSkeleton />}>
      <RemindersCalendarView snapshot={snapshot} />
    </Suspense>
  );
}
