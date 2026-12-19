import type { Metadata } from 'next';
import { loadPageWorkspace } from '@/lib/auth/workspace';
import { WorkspaceSetupView } from '@/components/layout/workspace-setup-view';
import { HousingUnitsView } from '@/features/farms/farm-views';

export const metadata: Metadata = {
  title: 'Kandang dan Unit Pemeliharaan',
};

export default async function FarmHousingPage() {
  const { session, snapshot, errorMessage } = await loadPageWorkspace();
  if (!snapshot) {
    return <WorkspaceSetupView session={session} errorMessage={errorMessage} />;
  }
  return <HousingUnitsView snapshot={snapshot} />;
}
