import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getSessionUserId } from '@/shared/infrastructure/auth/session';
import { DesktopHome } from '@/components/DesktopHome';
import { OpenSourceShowcase } from '@/components/showcase/OpenSourceShowcase';
import { isDesktopEdition } from '@/shared/infrastructure/config/desktopEdition';
import { createIdentityUseCases } from '@/contexts/identity/infrastructure/createIdentityUseCases';
import { homePathForRole } from '@/contexts/identity/domain/value-objects/UserRole';
import { SqlitePractitionerProfileRepository } from '@/contexts/practitioner/infrastructure/persistence/SqlitePractitionerProfileRepository';
import { desktopHomeTexts } from '@/components/desktopHomeTexts';
import { requestLanguage } from '@/shared/infrastructure/i18n/requestLanguage';

export async function generateMetadata(): Promise<Metadata> {
  if (isDesktopEdition()) {
    const texts = desktopHomeTexts[await requestLanguage()];
    return { title: texts.metaTitle, description: texts.metaDescription };
  }
  const title = 'Escucha Interna · Gestión de consulta para Windows';
  const description = 'La agenda, las historias y los cobros de tu consulta, en tu PC. Lo hizo un psicólogo, es gratis, funciona sin internet y su código está abierto.';
  return {
    title, description,
    alternates: { canonical: 'https://escuchainterna.com' },
    openGraph: { title, description, url: 'https://escuchainterna.com', siteName: 'Escucha Interna', locale: 'es_ES', type: 'website', images: [{ url: 'https://escuchainterna.com/showcase/social.png', width: 1200, height: 630, alt: 'Escucha Interna, para la consulta de psicología, junto a hojas y flores dibujadas con tinta' }] },
    twitter: { card: 'summary_large_image', title, description },
  };
}

export default async function Home() {
  // La portada pública no consulta cuentas, expedientes ni la base operativa.
  if (!isDesktopEdition()) return <OpenSourceShowcase />;
  const userId = await getSessionUserId();
  if (userId) {
    const context = await createIdentityUseCases().getSessionContext.get(userId);
    if (context && context.status !== 'suspendido') {
      const profile = await new SqlitePractitionerProfileRepository().findByUserId(userId);
      redirect(context.isReception ? '/recepcion' : homePathForRole(context.role, profile?.onboardingCompleted ?? false));
    }
  }
  return <DesktopHome authenticated={false} language={await requestLanguage()} />;
}
