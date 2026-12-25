'use client';

import Link from 'next/link';
import { useActionState, useState } from 'react';
import { LogoMark, Wordmark } from '@/components/Logo';
import { Button, Input } from '@/components/ui';
import { useLanguage } from '@/components/language/LanguageProvider';
import type { GoogleIdentity } from '@/components/desktop/desktopBridge';
import { continueWithGoogleAction, loginAction, type AuthFormState } from './actions';
import { GoogleButton, LinkGoogleForm, OrWithEmail, carryGoogle, useGoogle } from './GoogleAccess';
import { googleTexts } from './googleTexts';
import { loginTexts } from './loginTexts';

const INITIAL: AuthFormState = {};

export function LoginCard({ desktopEdition = false, emptyInstallation = false, rememberedEmail = '' }: { desktopEdition?: boolean; emptyInstallation?: boolean; rememberedEmail?: string }) {
  const [state, dispatch, pending] = useActionState(loginAction, INITIAL);
  const [email, setEmail] = useState(rememberedEmail);
  const [recovering, setRecovering] = useState(false);
  const [recoveryError, setRecoveryError] = useState('');
  // El inglés es del programa de PC; la web se lee siempre en español.
  const { language } = useLanguage();
  const texts = loginTexts[language];
  const google = useGoogle();
  const [remember, setRemember] = useState(!!rememberedEmail);
  const [linking, setLinking] = useState<GoogleIdentity | null>(null);
  const [googleError, setGoogleError] = useState('');
  const [entering, setEntering] = useState(false);

  async function continueWithGoogle(): Promise<void> {
    setGoogleError('');
    try {
      const identity = await google.ask();
      if (!identity) return;
      setEntering(true);
      const result = await continueWithGoogleAction(identity.ticket, remember);
      if (result?.step === 'vincular') setLinking(identity);
      else if (result?.step === 'crear') { carryGoogle(identity); window.location.assign('/registro'); return; }
      else if (result?.error) setGoogleError(result.error);
      else return;
      setEntering(false);
    } catch { setGoogleError(googleTexts[language].failed); setEntering(false); }
  }

  async function recoverAccount(): Promise<void> {
    if (emptyInstallation) { setRecoveryError(texts.recovery.empty); return; }
    if (!email.trim()) { setRecoveryError(texts.recovery.missingEmail); return; }
    const bridge = (window as Window & { escuchaDesktop?: { recoverLocalAccount(email: string): Promise<void> } }).escuchaDesktop;
    if (!bridge?.recoverLocalAccount) { setRecoveryError(texts.recovery.outsideProgram); return; }
    setRecovering(true);
    setRecoveryError('');
    try { await bridge.recoverLocalAccount(email.trim().toLowerCase()); }
    catch { setRecoveryError(texts.recovery.failed); }
    finally { setRecovering(false); }
  }

  return (
    <div className="w-full max-w-sm rounded-card border border-line bg-surface p-8 shadow-card">
      <div className="mb-6 text-center">
        <div className="flex items-center justify-center gap-2">
          <LogoMark size={30} />
          <p className="text-2xl font-bold tracking-tight text-ink">
            <Wordmark />
          </p>
        </div>
        <h1 className="mt-4 text-lg font-semibold text-ink">{texts.welcome}</h1>
        <p className="mt-1 text-sm text-ink-soft">{desktopEdition ? texts.lead : 'Inicia sesión para continuar'}</p>
      </div>

      {emptyInstallation ? (
        <div role="status" data-empty-installation className="mb-4 rounded-lg border border-line bg-bg p-3 text-sm text-ink">
          <p className="font-semibold">{texts.empty.title}</p>
          <p className="mt-1 text-ink-soft">
            {texts.empty.before}<strong className="font-semibold text-ink">{texts.empty.restore}</strong>{texts.empty.or}
            <strong className="font-semibold text-ink">{texts.empty.sync}</strong>{texts.empty.firstTime}
            <Link href="/registro" className="font-medium text-primary hover:underline dark:text-accent-2">{texts.empty.create}</Link>{texts.empty.after}
          </p>
        </div>
      ) : null}

      {linking ? <LinkGoogleForm google={linking} remember={remember} onBack={() => setLinking(null)} /> : <>
      {google.available ? <>
        <GoogleButton waiting={google.waiting} disabled={pending || recovering || entering} label={entering ? googleTexts[language].entering : undefined} onClick={() => void continueWithGoogle()} onCancel={google.cancel} />
        {googleError ? <p role="alert" className="mt-2 text-sm text-danger">{googleError}</p> : null}
        <OrWithEmail />
      </> : null}
      <form action={dispatch} className="space-y-3">
        <Input
          type="email"
          name="email"
          required
          aria-label={texts.email}
          placeholder={texts.emailPlaceholder}
          autoComplete="email"
          value={email}
          onChange={event => setEmail(event.target.value)}
        />
        <Input
          type="password"
          name="password"
          required
          minLength={6}
          aria-label={texts.password}
          placeholder={texts.passwordPlaceholder}
          autoComplete="current-password"
        />
        <label className="flex cursor-pointer items-start gap-2 rounded-lg bg-bg p-3 text-sm text-ink">
          <input type="checkbox" name="rememberAccount" value="yes" checked={remember} onChange={event => setRemember(event.target.checked)} className="mt-0.5 h-4 w-4 accent-primary" />
          <span>{texts.remember}<span className="mt-0.5 block text-xs text-ink-soft">{texts.rememberHint}</span></span>
        </label>
        {state.error ? <p role="alert" className="text-sm text-danger">{state.error}</p> : null}
        <Button type="submit" size="lg" disabled={pending || recovering} className="w-full">
          {pending ? texts.submitting : texts.submit}
        </Button>
      </form>

      <div className="mt-4 space-y-2 text-center text-sm">
        {desktopEdition ? <button type="button" disabled={pending || recovering} onClick={recoverAccount} className="w-full font-medium text-primary hover:underline disabled:opacity-60 dark:text-accent-2">
          {recovering ? texts.recovering : texts.forgot}
        </button> : <Link href="/recuperar" className="block font-medium text-primary dark:text-accent-2 hover:underline">
          ¿Olvidaste tu contraseña?
        </Link>}
        {recoveryError ? <p role="alert" className="text-sm text-danger">{recoveryError}</p> : null}
        <p className="text-ink-soft">
          {texts.firstTime}{' '}
          <Link href="/registro" className="font-medium text-primary dark:text-accent-2 hover:underline">
            {texts.create}
          </Link>
        </p>
      </div>
      </>}
      {desktopEdition ? <p className="mt-4 border-t border-line pt-4 text-center text-xs text-ink-soft">{texts.localNote}</p> : null}
    </div>
  );
}
