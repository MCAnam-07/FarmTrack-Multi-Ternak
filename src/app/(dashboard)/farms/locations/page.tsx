import type { Metadata } from 'next';
import { loadPageWorkspace } from '@/lib/auth/workspace';
import { WorkspaceSetupView } from '@/components/layout/workspace-setup-view';
import { FarmLocationsView } from '@/features/farms/farm-views';

export const metadata: Metadata = {
  title: 'Lokasi Peternakan',
};

export default async function FarmLocationsPage() {
  const { session, snapshot, errorMessage } = await loadPageWorkspace();
  if (!snapshot) {
    return <WorkspaceSetupView session={session} errorMessage={errorMessage} />;
  }
  return <FarmLocationsView snapshot={snapshot} />;
}
