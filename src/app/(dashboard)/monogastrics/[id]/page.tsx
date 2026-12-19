import type { Metadata } from 'next';
import { requirePageSession } from '@/lib/auth/session';
import { getFarmWorkspaceSnapshot } from '@/lib/db/repository';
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
  const session = await requirePageSession();
  const snapshot = await getFarmWorkspaceSnapshot(session.user.id, session.activeFarm!.id);
  return (
    <IndividualAnimalProfileView
      snapshot={snapshot}
      animalId={id}
      backHref="/monogastrics"
      backLabel="Monogastrik"
    />
  );
}
