import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { createIdentityUseCases } from '@/contexts/identity/infrastructure/createIdentityUseCases';
import { getSessionUserId } from '@/shared/infrastructure/auth/session';
import { isDesktopEdition } from '@/shared/infrastructure/config/desktopEdition';
import { requestLanguage } from '@/shared/infrastructure/i18n/requestLanguage';
import { WalkthroughGuide } from './WalkthroughGuide';
import { walkthroughTexts } from './walkthroughTexts';

export async function generateMetadata(): Promise<Metadata> {
  return { title: walkthroughTexts[await requestLanguage()].pageTitle };
}

/**
 * Recorrido de bienvenida del programa de PC. A quien estrena su consulta se le abre solo
 * (lo decide `/onboarding`); cualquier titular puede volver a abrirlo desde Ayuda.
 */
export default async function BienvenidaPage() {
  if (!isDesktopEdition()) notFound();
  const userId = await getSessionUserId();
  if (!userId) redirect('/login');
  const context = await createIdentityUseCases().getSessionContext.get(userId);
  if (!context || context.status === 'suspendido') redirect('/login');
  // La copia de la consulta es asunto de quien es titular.
  if (context.isAssistant || context.isReception || context.role === 'professor') redirect('/');

  return (
    <div className="min-h-screen bg-bg">
      <WalkthroughGuide consultationConfigured={context.onboardingCompleted} />
    </div>
  );
}
