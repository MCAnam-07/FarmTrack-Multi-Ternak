import type { Metadata } from 'next';
import { loadPageWorkspace } from '@/lib/auth/workspace';
import { WorkspaceSetupView } from '@/components/layout/workspace-setup-view';
import { IndividualAnimalProfileView } from '@/features/ruminants/ruminant-views';

export const metadata: Metadata = {
  title: 'Profil Individu Monogastrik',
};

export default async function MonogastricProfilePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { session, snapshot, errorMessage } = await loadPageWorkspace();
  if (!snapshot) {
    return <WorkspaceSetupView session={session} errorMessage={errorMessage} />;
  }
  return (
    <IndividualAnimalProfileView
      snapshot={snapshot}
      animalId={id}
      backHref="/monogastrics"
      backLabel="Monogastrik"
    />
  );
}
