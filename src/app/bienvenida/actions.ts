'use server';

import { notFound, redirect } from 'next/navigation';
import { CloseWalkthroughMessage } from '@/contexts/practitioner/application/welcome-walkthrough/WelcomeWalkthroughMessages';
import { createCloseWelcomeWalkthrough } from '@/contexts/practitioner/infrastructure/createWelcomeWalkthrough';
import { SqlitePractitionerProfileRepository } from '@/contexts/practitioner/infrastructure/persistence/SqlitePractitionerProfileRepository';
import { getSessionUserId } from '@/shared/infrastructure/auth/session';
import { isDesktopEdition } from '@/shared/infrastructure/config/desktopEdition';
import { pathAfterWalkthrough } from './walkthroughSteps';

/** Deja constancia de que el recorrido se cerró y lleva a lo que sigue. */
async function closeWalkthrough(outcome: 'completado' | 'omitido'): Promise<never> {
  if (!isDesktopEdition()) notFound();
  const userId = await getSessionUserId();
  if (!userId) redirect('/login');
  await createCloseWelcomeWalkthrough().close(new CloseWalkthroughMessage(userId, outcome));
  const profile = await new SqlitePractitionerProfileRepository().findByUserId(userId);
  redirect(pathAfterWalkthrough(profile?.onboardingCompleted ?? false));
}

export async function finishWalkthroughAction(): Promise<void> {
  await closeWalkthrough('completado');
}

export async function skipWalkthroughAction(): Promise<void> {
  await closeWalkthrough('omitido');
}
