import { translations, type Language } from '@/shared/domain/language';

/** Inicio de sesión (y su segundo paso) en el idioma del programa. Lo que es solo de la web sigue en su componente. */
export const loginTexts = translations(
  {
    pageTitle: 'Iniciar sesión · EscuchaInterna',
    welcome: 'Bienvenido/a',
    lead: 'EscuchaInterna para PC · Inicia sesión en tu cuenta local',
    empty: {
      title: 'Esta instalación todavía no tiene cuentas.',
      before: 'Si ya usabas EscuchaInterna, tu consulta no se ha perdido: tráela desde el menú ',
      restore: 'Archivo → Restaurar respaldo…',
      or: ' o ',
      sync: 'Sincronización con Google Drive…',
      firstTime: ' Si es tu primera vez, ',
      create: 'crea tu cuenta',
      after: '.',
    },
    email: 'Correo electrónico',
    emailPlaceholder: 'Correo electrónico *',
    password: 'Contraseña',
    passwordPlaceholder: 'Contraseña *',
    remember: 'Recordar cuenta en esta PC',
    rememberHint: 'Guarda tu correo y mantiene la sesión hasta 30 días. Úsalo en tu equipo personal.',
    submit: 'Iniciar sesión',
    submitting: 'Un momento…',
    forgot: '¿Olvidaste tu contraseña?',
    recovering: 'Preparando recuperación…',
    firstTime: '¿Primera vez aquí?',
    create: 'Crea tu cuenta',
    localNote: 'Esta cuenta pertenece a esta instalación. Tus datos se guardan en esta PC y no se sincronizan con la web.',
    recovery: {
      empty: 'Esta instalación todavía no tiene cuentas, así que no hay ninguna que recuperar aquí. Trae tu consulta desde el menú Archivo o crea tu cuenta.',
      missingEmail: 'Escribe arriba el correo de tu cuenta local.',
      outsideProgram: 'Para recuperar tu cuenta local, abre EscuchaInterna desde su acceso directo en Windows.',
      failed: 'No se pudo abrir la recuperación. Revisa el correo y vuelve a intentarlo.',
    },
    wrongCredentials: 'Correo o contraseña incorrectos.',
    locked: (minutes: number) => `Demasiados intentos fallidos. Por seguridad, vuelve a intentarlo en ${minutes} ${minutes === 1 ? 'minuto' : 'minutos'}.`,
    failed: 'No se pudo iniciar sesión.',
    totp: {
      pageTitle: 'Verificación en dos pasos · EscuchaInterna',
      title: 'Verificación en dos pasos',
      lead: 'Escribe el código de 6 dígitos de tu app de autenticación.',
      code: 'Código de 6 dígitos',
      submit: 'Verificar y entrar',
      submitting: 'Verificando…',
      noAccess: '¿No puedes acceder a tu app?',
      back: 'Volver al inicio de sesión',
      wrongCode: 'Código incorrecto. Revisa tu app de autenticación e inténtalo de nuevo.',
    },
  },
  {
    pageTitle: 'Sign in · EscuchaInterna',
    welcome: 'Welcome',
    lead: 'EscuchaInterna for PC · Sign in to your local account',
    empty: {
      title: 'This installation has no accounts yet.',
      before: 'If you already used EscuchaInterna, your practice is not lost: bring it back from the menu ',
      restore: 'File → Restore backup…',
      or: ' or ',
      sync: 'Sync with Google Drive…',
      firstTime: ' If this is your first time, ',
      create: 'create your account',
      after: '.',
    },
    email: 'Email',
    emailPlaceholder: 'Email *',
    password: 'Password',
    passwordPlaceholder: 'Password *',
    remember: 'Remember this account on this PC',
    rememberHint: 'It saves your email and keeps you signed in for up to 30 days. Use it on your own computer.',
    submit: 'Sign in',
    submitting: 'One moment…',
    forgot: 'Forgot your password?',
    recovering: 'Preparing recovery…',
    firstTime: 'First time here?',
    create: 'Create your account',
    localNote: 'This account belongs to this installation. Your data is stored on this PC and is not synced with the web.',
    recovery: {
      empty: 'This installation has no accounts yet, so there is none to recover here. Bring your practice back from the File menu or create your account.',
      missingEmail: 'Type the email of your local account above.',
      outsideProgram: 'To recover your local account, open EscuchaInterna from its Windows shortcut.',
      failed: 'Recovery could not be opened. Check the email and try again.',
    },
    wrongCredentials: 'Wrong email or password.',
    locked: (minutes: number) => `Too many failed attempts. For your security, try again in ${minutes} ${minutes === 1 ? 'minute' : 'minutes'}.`,
    failed: 'Sign-in failed. Please try again.',
    totp: {
      pageTitle: 'Two-step verification · EscuchaInterna',
      title: 'Two-step verification',
      lead: 'Type the 6-digit code from your authenticator app.',
      code: '6-digit code',
      submit: 'Verify and sign in',
      submitting: 'Verifying…',
      noAccess: 'Can’t get to your app?',
      back: 'Back to sign-in',
      wrongCode: 'Wrong code. Check your authenticator app and try again.',
    },
  },
);

/**
 * Reglas del dominio que tienen versión en inglés. La acción las reconoce con `instanceof`:
 * el nombre de la clase no sirve de clave, porque la construcción final lo minifica.
 */
export type LoginRule = 'AccountSuspendedError';

// Las reglas del dominio dan su aviso en español; esta es su versión en inglés.
const RULES_IN_ENGLISH: Record<LoginRule, string> = {
  AccountSuspendedError: 'Your account is suspended.',
};

/** Aviso de un inicio de sesión fallido (distinto de credenciales incorrectas) en el idioma del programa. */
export function loginErrorText(error: unknown, language: Language, rule: LoginRule | null = null): string {
  const texts = loginTexts[language];
  if (!(error instanceof Error)) return texts.failed;
  if (language === 'es') return error.message || texts.failed;
  return rule ? RULES_IN_ENGLISH[rule] : texts.failed;
}
