'use server';

import { redirect } from 'next/navigation';
import { createIdentityUseCases } from '@/contexts/identity/infrastructure/createIdentityUseCases';
import { AccountSuspendedError } from '@/contexts/identity/domain/errors/AccountSuspendedError';
import { InvalidCredentialsError } from '@/contexts/identity/domain/errors/InvalidCredentialsError';
import { homePathForRole, isUserRole } from '@/contexts/identity/domain/value-objects/UserRole';
import { SqlitePractitionerProfileRepository } from '@/contexts/practitioner/infrastructure/persistence/SqlitePractitionerProfileRepository';
import {
  clearTotpChallenge,
  createSession,
  createTotpChallenge,
  destroySession,
  readTotpChallenge,
  readTotpRememberAccount,
} from '@/shared/infrastructure/auth/session';
import {
  clearLoginAttempts,
  lockStatus,
  registerFailedAttempt,
} from '@/shared/infrastructure/auth/loginAttempts';
import { totpEnabled, verifyUserTotp } from '@/shared/infrastructure/auth/totp';
import { getDatabaseAdapter } from '@/shared/infrastructure/persistence/SqliteAdapter';
import { rememberAccount } from '@/shared/infrastructure/auth/rememberedAccount';
import { requestLanguage } from '@/shared/infrastructure/i18n/requestLanguage';
import { consumeGoogleTicket, readGoogleTicket } from '@/shared/infrastructure/auth/desktopGoogleIdentity';
import { GoogleAccountInUseError } from '@/contexts/identity/domain/errors/GoogleAccountInUseError';
import { loginErrorText, loginTexts } from './loginTexts';
import { googleTexts } from './googleTexts';

export interface AuthFormState {
  error?: string;
}

async function destinationFor(userId: string): Promise<string> {
  const row = (await getDatabaseAdapter().queryRow('SELECT role FROM users WHERE id = ?', [
    userId,
  ])) as { role: string } | null;
  const role = row && isUserRole(row.role) ? row.role : 'psychologist';
  const profile = await new SqlitePractitionerProfileRepository().findByUserId(userId);
  return homePathForRole(role, profile?.onboardingCompleted ?? false);
}

export async function loginAction(_prev: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const email = String(formData.get('email') ?? '').trim().toLowerCase();
  const password = String(formData.get('password') ?? '');
  const remember = formData.get('rememberAccount') === 'yes';

  // Bloqueo por intentos (v3 §1.3): aplica ANTES de validar, sin revelar si
  // el correo existe.
  const language = await requestLanguage();
  const texts = loginTexts[language];
  const lock = await lockStatus(email);
  if (lock.locked) return { error: texts.locked(lock.minutesLeft) };

  let userId: string;
  try {
    const result = await createIdentityUseCases().loginUser.login(email, password);
    userId = result.userId;
  } catch (error) {
    if (error instanceof InvalidCredentialsError) {
      const after = await registerFailedAttempt(email);
      return { error: after.locked ? texts.locked(after.minutesLeft) : texts.wrongCredentials };
    }
    // La regla se reconoce por su clase: en la construcción final el nombre se minifica.
    return { error: loginErrorText(error, language, error instanceof AccountSuspendedError ? 'AccountSuspendedError' : null) };
  }

  await clearLoginAttempts(email);

  return enter(userId, email, remember);
}

/** La identidad ya está comprobada (contraseña o Google): falta el segundo factor, si lo tiene. */
async function enter(userId: string, email: string, remember: boolean): Promise<never> {
  // Segundo factor: con TOTP activo NO se crea sesión todavía; se emite un
  // reto temporal firmado (5 min) y se pide el código.
  if (await totpEnabled(userId)) {
    await createTotpChallenge(userId, remember);
    redirect('/login/totp');
  }

  await rememberAccount(email, remember);
  await createSession(userId, remember);
  redirect(await destinationFor(userId));
}

export interface GoogleArrivalState extends AuthFormState {
  /** Lo que falta: confirmar la contraseña de la cuenta que ya existe, o crear una. */
  step?: 'vincular' | 'crear';
}

/** Vuelve del navegador con la respuesta de Google. Si ya abre una cuenta de esta PC, entra. */
export async function continueWithGoogleAction(ticket: string, remember: boolean): Promise<GoogleArrivalState> {
  const language = await requestLanguage();
  const identity = readGoogleTicket(ticket);
  if (!identity) return { error: googleTexts[language].expired };
  let arrival;
  try { arrival = await createIdentityUseCases().googleAccess.arrive(identity); }
  catch (error) { return { error: loginErrorText(error, language, error instanceof AccountSuspendedError ? 'AccountSuspendedError' : null) }; }
  if (arrival.step !== 'entrar') return { step: arrival.step };
  consumeGoogleTicket(identity);
  return enter(arrival.userId, arrival.email, remember === true);
}

/** La cuenta ya existía: su contraseña, una vez, demuestra que es de la misma persona. */
export async function linkGoogleAction(_prev: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const language = await requestLanguage();
  const texts = loginTexts[language];
  const identity = readGoogleTicket(formData.get('googleTicket'));
  if (!identity) return { error: googleTexts[language].expired };
  const lock = await lockStatus(identity.email);
  if (lock.locked) return { error: texts.locked(lock.minutesLeft) };

  const identityCases = createIdentityUseCases();
  let userId: string;
  try {
    ({ userId } = await identityCases.loginUser.login(identity.email, String(formData.get('password') ?? '')));
    await getDatabaseAdapter().transaction(() => identityCases.googleAccess.link(userId, identity));
  } catch (error) {
    if (error instanceof InvalidCredentialsError) {
      const after = await registerFailedAttempt(identity.email);
      return { error: after.locked ? texts.locked(after.minutesLeft) : googleTexts[language].wrongPassword };
    }
    if (error instanceof GoogleAccountInUseError) return { error: googleTexts[language].inUse };
    return { error: loginErrorText(error, language, error instanceof AccountSuspendedError ? 'AccountSuspendedError' : null) };
  }
  consumeGoogleTicket(identity);
  await clearLoginAttempts(identity.email);
  return enter(userId, identity.email, formData.get('rememberAccount') === 'yes');
}

export async function verifyTotpAction(_prev: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const code = String(formData.get('codigo') ?? '').trim();

  const userId = await readTotpChallenge();
  if (!userId) redirect('/login');

  const userRow = (await getDatabaseAdapter().queryRow('SELECT email FROM users WHERE id = ?', [
    userId,
  ])) as { email: string } | null;
  if (!userRow) redirect('/login');

  const valid = await verifyUserTotp(userId, code);
  if (!valid) {
    // Los códigos fallidos también cuentan para el bloqueo del correo.
    const after = await registerFailedAttempt(userRow.email);
    if (after.locked) {
      await clearTotpChallenge();
      redirect('/login');
    }
    return { error: loginTexts[await requestLanguage()].totp.wrongCode };
  }

  await clearLoginAttempts(userRow.email);
  const remember = await readTotpRememberAccount();
  await clearTotpChallenge();
  await rememberAccount(userRow.email, remember);
  await createSession(userId, remember);
  redirect(await destinationFor(userId));
}

export async function logoutAction(): Promise<void> {
  await destroySession();
  redirect('/login');
}
