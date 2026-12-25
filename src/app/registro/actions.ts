'use server';

import { redirect } from 'next/navigation';
import { createIdentityUseCases } from '@/contexts/identity/infrastructure/createIdentityUseCases';
import { RegisterPractitionerMessage } from '@/contexts/identity/application/register-practitioner/RegisterPractitionerMessage';
import { createSession } from '@/shared/infrastructure/auth/session';
import { getAppBaseUrl } from '@/shared/infrastructure/config/appBaseUrl';
import { getDatabaseAdapter } from '@/shared/infrastructure/persistence/SqliteAdapter';
import { isDesktopEdition } from '@/shared/infrastructure/config/desktopEdition';
import { requestLanguage } from '@/shared/infrastructure/i18n/requestLanguage';
import { EmailAlreadyRegisteredError } from '@/contexts/identity/domain/errors/EmailAlreadyRegisteredError';
import { TermsNotAcceptedError } from '@/contexts/identity/domain/errors/TermsNotAcceptedError';
import { WeakPasswordError } from '@/contexts/identity/domain/errors/WeakPasswordError';
import { consumeGoogleTicket, readGoogleTicket } from '@/shared/infrastructure/auth/desktopGoogleIdentity';
import { googleTexts } from '../login/googleTexts';
import { registerErrorText, type RegisterRule } from './registerTexts';

/** Regla del dominio que impidió el registro, si es una de las que el programa sabe decir en inglés. */
function brokenRule(error: unknown): RegisterRule | null {
  if (error instanceof TermsNotAcceptedError) return 'TermsNotAcceptedError';
  if (error instanceof WeakPasswordError) return 'WeakPasswordError';
  if (error instanceof EmailAlreadyRegisteredError) return 'EmailAlreadyRegisteredError';
  return null;
}

export interface RegisterFormState {
  error?: string;
  /** Creada con Google y con permiso de Drive: la página guarda la copia antes de seguir. */
  created?: boolean;
}

export async function registerAction(
  _prev: RegisterFormState,
  formData: FormData,
): Promise<RegisterFormState> {
  let userId: string;
  const identity = createIdentityUseCases();
  // Con Google, el correo es el que confirmó Google y no el que diga el formulario.
  const ticket = formData.get('googleTicket');
  const google = ticket ? readGoogleTicket(ticket) : null;
  if (ticket && !google) return { error: googleTexts[await requestLanguage()].expired };
  try {
    const message = new RegisterPractitionerMessage({
      fullName: String(formData.get('nombre') ?? ''),
      email: google?.email ?? String(formData.get('email') ?? ''),
      password: String(formData.get('password') ?? ''),
      phoneDialCode: String(formData.get('lada') ?? '+57'),
      phoneNumber: String(formData.get('telefono') ?? ''),
      acceptedTerms: formData.get('terminos') === 'on' || formData.get('terminos') === '1',
      referralCode: isDesktopEdition() ? null : String(formData.get('ref') ?? ''),
    });
    userId = await getDatabaseAdapter().transaction(async () => {
      const id = await identity.registerPractitioner.register(message);
      if (google) await identity.googleAccess.link(id, google);
      return id;
    });
    if (google) consumeGoogleTicket(google);
  } catch (error) {
    return { error: registerErrorText(error, await requestLanguage(), brokenRule(error)) };
  }
  // Doble opt-in NO bloqueante: se envía el correo de verificación pero el alta no
  // depende de su éxito. La cuenta queda usable; el banner recuerda confirmar.
  if (!isDesktopEdition()) {
    try {
      await identity.requestEmailVerification.request(userId, getAppBaseUrl());
    } catch {
      /* el envío nunca debe impedir el registro */
    }
  }
  await createSession(userId);
  if (google && formData.get('guardarEnDrive') === 'yes') return { created: true };
  // En el programa de PC, `/onboarding` abre antes el recorrido de bienvenida (copia en Drive incluida).
  redirect('/onboarding');
}
