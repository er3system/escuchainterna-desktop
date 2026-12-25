'use server';

import { revalidatePath } from 'next/cache';
import { createIdentityUseCases } from '@/contexts/identity/infrastructure/createIdentityUseCases';
import { GoogleAccountInUseError } from '@/contexts/identity/domain/errors/GoogleAccountInUseError';
import { IncorrectPasswordError } from '@/contexts/identity/domain/errors/IncorrectPasswordError';
import { requireSessionUserId } from '@/shared/infrastructure/auth/session';
import { consumeGoogleTicket, readGoogleTicket } from '@/shared/infrastructure/auth/desktopGoogleIdentity';
import { getDatabaseAdapter } from '@/shared/infrastructure/persistence/SqliteAdapter';
import { requestLanguage } from '@/shared/infrastructure/i18n/requestLanguage';
import { googleTexts } from '@/app/login/googleTexts';

export interface GoogleLinkState {
  ok?: boolean;
  error?: string;
}

function said(error: unknown, texts: (typeof googleTexts)['es']): string {
  if (error instanceof IncorrectPasswordError) return texts.wrongPassword;
  if (error instanceof GoogleAccountInUseError) return texts.inUse;
  return texts.failed;
}

/** Vincula la cuenta de Google a la cuenta abierta, confirmando su contraseña. */
export async function linkGoogleAccountAction(_prev: GoogleLinkState, formData: FormData): Promise<GoogleLinkState> {
  const userId = await requireSessionUserId();
  const texts = googleTexts[await requestLanguage()];
  const identity = readGoogleTicket(formData.get('googleTicket'));
  if (!identity) return { error: texts.expired };
  try {
    await getDatabaseAdapter().transaction(() => createIdentityUseCases().googleAccess.linkConfirmed(userId, String(formData.get('password') ?? ''), identity));
  } catch (error) { return { error: said(error, texts) }; }
  consumeGoogleTicket(identity);
  revalidatePath('/configuracion/seguridad');
  return { ok: true };
}

export async function unlinkGoogleAccountAction(_prev: GoogleLinkState, formData: FormData): Promise<GoogleLinkState> {
  const userId = await requireSessionUserId();
  const texts = googleTexts[await requestLanguage()];
  try {
    await createIdentityUseCases().googleAccess.unlinkConfirmed(userId, String(formData.get('password') ?? ''));
  } catch (error) { return { error: said(error, texts) }; }
  revalidatePath('/configuracion/seguridad');
  return { ok: true };
}
