import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import '@/styles/profile-themes-pack-a.css';
import '@/styles/profile-themes-pack-b.css';
import { buildPublicProfileByHandle } from '@/lib/server/controllers/core/publicProfileController';
import PublicProfileView from '@/components/profile/PublicProfileView';

export const dynamic = 'force-dynamic';

interface PageProps {
  params: Promise<{ handle: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { handle } = await params;
  const profile = await buildPublicProfileByHandle(handle);

  if (!profile) {
    return {
      title: 'Perfil no encontrado | 75 Days Challenge',
    };
  }

  const title = `${profile.name} (@${profile.handle}) · Nivel ${profile.level} | 75 Days Challenge`;
  const description = `${profile.rankTitle} · ${profile.achievements.unlockedCount} de ${profile.achievements.totalCount} logros · Racha máxima de ${profile.stats.maxStreak} días.`;

  return {
    title,
    description,
    openGraph: {
      title,
      description,
      type: 'profile',
    },
    twitter: {
      card: 'summary',
      title,
      description,
    },
  };
}

export default async function PublicProfilePage({ params }: PageProps) {
  const { handle } = await params;
  const profile = await buildPublicProfileByHandle(handle);

  if (!profile) {
    notFound();
  }

  return <PublicProfileView profile={profile} />;
}
