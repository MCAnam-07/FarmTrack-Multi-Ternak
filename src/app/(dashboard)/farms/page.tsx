import type { Metadata } from 'next';
import { loadPageWorkspace } from '@/lib/auth/workspace';
import { WorkspaceSetupView } from '@/components/layout/workspace-setup-view';
import { FarmProfileView } from '@/features/farms/farm-views';

export const metadata: Metadata = {
  title: 'Profil Peternakan',
};

export default async function FarmsPage() {
  const { session, snapshot, errorMessage } = await loadPageWorkspace();
  if (!snapshot) {
    return <WorkspaceSetupView session={session} errorMessage={errorMessage} />;
  }
  return <FarmProfileView snapshot={snapshot} />;
}
