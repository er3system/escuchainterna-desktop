import { translations, type Language } from '@/shared/domain/language';

/** Crear la cuenta local del programa de PC. Lo que es solo de la web sigue en su componente. */
export const registerTexts = translations(
  {
    pageTitle: 'Crear cuenta · EscuchaInterna',
    title: 'Crea tu cuenta local',
    lead: 'EscuchaInterna para PC. Tu cuenta y tus datos se guardan en este equipo, sin suscripción.',
    otherPc: 'Ya tengo mi consulta en Drive: traerla antes de registrarme',
    name: 'Nombre completo *',
    namePlaceholder: 'P. ej. Mariana López Rivera',
    email: 'Correo electrónico *',
    emailPlaceholder: 'tucorreo@ejemplo.com',
    password: 'Contraseña *',
    passwordHint: '(mínimo 10 caracteres con letra y número, o una frase de 14+)',
    passwordPlaceholder: 'Contraseña',
    terms: { before: 'Acepto los ', terms: 'términos y condiciones', between: ' y la ', privacy: 'política de privacidad', after: '.' },
    submit: 'Crear cuenta y empezar',
    submitting: 'Creando tu cuenta…',
    localNote: 'Tu correo identifica esta cuenta local; no hace falta verificarlo por internet. Guarda tu contraseña en un lugar seguro: esta edición no incluye recuperación de cuenta por correo.',
    haveAccount: '¿Ya tienes cuenta?',
    signIn: 'Inicia sesión',
    failed: 'No se pudo crear la cuenta.',
  },
  {
    pageTitle: 'Create account · EscuchaInterna',
    title: 'Create your local account',
    lead: 'EscuchaInterna for PC. Your account and your data are stored on this computer, with no subscription.',
    otherPc: 'My practice is already in Drive: bring it here before I sign up',
    name: 'Full name *',
    namePlaceholder: 'E.g. Mariana López Rivera',
    email: 'Email *',
    emailPlaceholder: 'you@example.com',
    password: 'Password *',
    passwordHint: '(at least 10 characters with a letter and a number, or a phrase of 14 or more)',
    passwordPlaceholder: 'Password',
    terms: { before: 'I accept the ', terms: 'terms and conditions', between: ' and the ', privacy: 'privacy policy', after: '.' },
    submit: 'Create account and start',
    submitting: 'Creating your account…',
    localNote: 'Your email identifies this local account; it does not need to be verified online. Keep your password in a safe place: this edition does not include account recovery by email.',
    haveAccount: 'Already have an account?',
    signIn: 'Sign in',
    failed: 'The account could not be created. Check the details and try again.',
  },
);

/**
 * Reglas del dominio que tienen versión en inglés. La acción las reconoce con `instanceof`:
 * el nombre de la clase no sirve de clave, porque la construcción final lo minifica.
 */
export type RegisterRule = 'TermsNotAcceptedError' | 'WeakPasswordError' | 'EmailAlreadyRegisteredError';

// Las reglas del dominio dan su aviso en español; esta es su versión en inglés.
const RULES_IN_ENGLISH: Record<RegisterRule, string> = {
  TermsNotAcceptedError: 'You need to accept the terms and conditions and the privacy policy.',
  WeakPasswordError: 'Choose a stronger password: at least 10 characters with a letter and a number (or a phrase of 14 or more), and not a common one.',
  EmailAlreadyRegisteredError: 'That email already has an account. Sign in or recover your password.',
};

/** Aviso de un registro fallido en el idioma del programa. Sin regla reconocida, en inglés sale el aviso general. */
export function registerErrorText(error: unknown, language: Language, rule: RegisterRule | null = null): string {
  const texts = registerTexts[language];
  if (!(error instanceof Error)) return texts.failed;
  if (language === 'es') return error.message || texts.failed;
  return rule ? RULES_IN_ENGLISH[rule] : texts.failed;
}
