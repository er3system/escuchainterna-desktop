'use client';

import { useActionState, useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { Button, Input } from '@/components/ui';
import { useLanguage } from '@/components/language/LanguageProvider';
import type { GoogleIdentity } from '@/components/desktop/desktopBridge';
import { linkGoogleAction, type AuthFormState } from './actions';
import { googleTexts } from './googleTexts';

const INITIAL: AuthFormState = {};
const CARRIED = 'ei-google';

/** Pregunta a Google desde el programa. Fuera de él, o sin identificador en el instalador, no se ofrece. */
export function useGoogle() {
  const [available, setAvailable] = useState(false);
  const [waiting, setWaiting] = useState(false);
  useEffect(() => {
    let current = true;
    window.escuchaDesktop?.googleAvailable?.().then((value) => { if (current) setAvailable(value === true); }, () => {});
    return () => { current = false; };
  }, []);

  async function ask(files = false): Promise<GoogleIdentity | null> {
    if (!window.escuchaDesktop?.identifyWithGoogle || waiting) return null;
    setWaiting(true);
    try { return await window.escuchaDesktop.identifyWithGoogle(files); }
    finally { setWaiting(false); }
  }

  return { available, waiting, ask, cancel: () => { void window.escuchaDesktop?.cancelGoogle?.(); } };
}

/** De «Iniciar sesión» a «Crear cuenta» sin volver a preguntar a Google. Se lee una sola vez. */
export function carryGoogle(identity: GoogleIdentity): void {
  sessionStorage.setItem(CARRIED, JSON.stringify(identity));
}
export function receiveGoogle(): GoogleIdentity | null {
  try {
    const value = JSON.parse(sessionStorage.getItem(CARRIED) ?? 'null') as GoogleIdentity | null;
    sessionStorage.removeItem(CARRIED);
    return typeof value?.ticket === 'string' && typeof value.email === 'string' ? value : null;
  } catch { return null; }
}

function GoogleLogo() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  );
}

export function GoogleButton({ waiting, disabled = false, label, onClick, onCancel }: { waiting: boolean; disabled?: boolean; label?: string; onClick: () => void; onCancel: () => void }) {
  const texts = googleTexts[useLanguage().language];
  if (waiting) {
    return (
      <div role="status" className="flex flex-wrap items-center justify-center gap-2 rounded-xl border border-line bg-bg p-3 text-sm text-ink">
        <RefreshCw size={16} aria-hidden="true" className="animate-spin" /> {texts.waiting}
        <button type="button" onClick={onCancel} className="font-medium text-primary underline dark:text-accent-2">{texts.cancel}</button>
      </div>
    );
  }
  return <Button type="button" variant="outline" size="lg" disabled={disabled} onClick={onClick} className="w-full"><GoogleLogo /> {label ?? texts.button}</Button>;
}

export function OrWithEmail() {
  const texts = googleTexts[useLanguage().language];
  return <p className="my-4 flex items-center gap-3 text-xs text-ink-soft before:h-px before:flex-1 before:bg-line after:h-px after:flex-1 after:bg-line">{texts.or}</p>;
}

/** La cuenta ya existía con ese correo: se confirma con su contraseña una sola vez. */
export function LinkGoogleForm({ google, remember, onBack }: { google: GoogleIdentity; remember: boolean; onBack: () => void }) {
  const texts = googleTexts[useLanguage().language];
  const [state, dispatch, pending] = useActionState(linkGoogleAction, INITIAL);
  return (
    <form action={dispatch} className="space-y-3" data-google-link>
      <h2 className="font-semibold text-ink">{texts.link.title}</h2>
      <p className="break-words text-sm text-ink-soft">{texts.link.lead(google.email)}</p>
      <input type="hidden" name="googleTicket" value={google.ticket} />
      {remember ? <input type="hidden" name="rememberAccount" value="yes" /> : null}
      <Input type="password" name="password" required autoFocus aria-label={texts.security.password} placeholder={texts.security.password} autoComplete="current-password" />
      {state.error ? <p role="alert" className="text-sm text-danger">{state.error}</p> : null}
      <Button type="submit" size="lg" disabled={pending} className="w-full">{pending ? texts.link.submitting : texts.link.submit}</Button>
      <Button type="button" variant="ghost" onClick={onBack} className="w-full">{texts.back}</Button>
    </form>
  );
}
