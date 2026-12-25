'use client';

import Link from 'next/link';
import { useActionState, useEffect, useState } from 'react';
import { UserCheck } from 'lucide-react';
import { LogoMark, Wordmark } from '@/components/Logo';
import { PhoneInput } from '@/components/PhoneInput';
import { Button, Input } from '@/components/ui';
import { useLanguage } from '@/components/language/LanguageProvider';
import type { GoogleIdentity } from '@/components/desktop/desktopBridge';
import { continueWithGoogleAction } from '../login/actions';
import { GoogleButton, LinkGoogleForm, OrWithEmail, receiveGoogle, useGoogle } from '../login/GoogleAccess';
import { googleTexts } from '../login/googleTexts';
import { registerAction, type RegisterFormState } from './actions';
import { registerTexts } from './registerTexts';

const INITIAL: RegisterFormState = {};

export function RegisterCard({ referralCode = '', desktopEdition = false }: { referralCode?: string; desktopEdition?: boolean }) {
  const [state, dispatch, pending] = useActionState(registerAction, INITIAL);
  const [phone, setPhone] = useState({ dialCode: '+57', number: '' });
  // El inglés es del programa de PC; la web se lee siempre en español.
  const { language } = useLanguage();
  const texts = registerTexts[language];
  const googleText = googleTexts[language];
  const access = useGoogle();
  const [google, setGoogle] = useState<GoogleIdentity | null>(null);
  const [linking, setLinking] = useState(false);
  const [drive, setDrive] = useState(false);
  const [checking, setChecking] = useState(false);
  const [googleError, setGoogleError] = useState('');

  useEffect(() => { const carried = receiveGoogle(); if (carried) setGoogle(carried); }, []);

  // La cuenta ya está creada: si Drive falla o se cancela, el recorrido de bienvenida lo vuelve a ofrecer.
  useEffect(() => {
    if (!state.created) return;
    void Promise.resolve(window.escuchaDesktop?.saveInGoogleDrive?.()).catch(() => {}).then(() => window.location.assign('/onboarding'));
  }, [state.created]);

  async function continueWithGoogle(): Promise<void> {
    setGoogleError('');
    try {
      const identity = await access.ask(drive);
      if (!identity) return;
      setChecking(true);
      const result = await continueWithGoogleAction(identity.ticket, true);
      if (result?.error) setGoogleError(result.error);
      else if (result?.step) { setGoogle(identity); setLinking(result.step === 'vincular'); }
      else return;
      setChecking(false);
    } catch { setGoogleError(googleText.failed); setChecking(false); }
  }

  // El formulario se vacía al enviarse; mientras Drive guarda, solo se dice que la cuenta ya existe.
  const saving = !!state.created;

  return (
    <div className="w-full max-w-md rounded-card border border-line bg-surface p-8 shadow-card">
      <div className="mb-6 text-center">
        <div className="flex items-center justify-center gap-2">
          <LogoMark size={30} />
          <p className="text-2xl font-bold tracking-tight text-ink">
            <Wordmark />
          </p>
        </div>
        <h1 className="mt-4 text-lg font-semibold text-ink">{desktopEdition ? texts.title : 'Crea tu cuenta'}</h1>
        <p className="mt-1 text-sm text-ink-soft">
          {desktopEdition ? texts.lead : 'Prueba gratis de 7 días, sin tarjeta. Tu consulta, organizada en un solo lugar.'}
        </p>
        {referralCode ? (
          <p className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-success-soft px-3 py-1 text-xs font-semibold text-success">
            <UserCheck size={13} /> Invitado por un colega ✓
          </p>
        ) : null}
      </div>

      {google && linking ? <LinkGoogleForm google={google} remember onBack={() => { setGoogle(null); setLinking(false); }} /> : saving ? <div data-google-saving role="status" className="rounded-lg border border-line bg-bg p-4 text-center text-sm text-ink">
        <p className="font-semibold">{googleText.create.saving}</p>
        <p className="mt-1 text-ink-soft">{googleText.create.savingNote}</p>
      </div> : <>
      {access.available && !google ? <>
        <GoogleButton waiting={access.waiting} disabled={pending || checking} label={checking ? googleText.entering : undefined} onClick={() => void continueWithGoogle()} onCancel={access.cancel} />
        <label className="mt-3 flex cursor-pointer items-start gap-2 rounded-lg bg-bg p-3 text-sm text-ink">
          <input type="checkbox" checked={drive} disabled={access.waiting || checking} onChange={event => setDrive(event.target.checked)} className="mt-0.5 h-4 w-4 accent-primary" />
          <span>{googleText.saveInDrive}<span className="mt-0.5 block text-xs text-ink-soft">{googleText.saveInDriveHint}</span></span>
        </label>
        {googleError ? <p role="alert" className="mt-2 text-sm text-danger">{googleError}</p> : null}
        <OrWithEmail />
      </> : null}
      {google ? <div data-google-create className="mb-4 rounded-lg border border-line bg-bg p-3 text-sm text-ink">
        <p className="font-semibold">{googleText.create.title}</p>
        <p className="mt-1 break-words text-ink-soft">{googleText.create.lead(google.email)}</p>
        <button type="button" disabled={pending} onClick={() => setGoogle(null)} className="mt-1 text-xs font-medium text-primary underline dark:text-accent-2">{googleText.create.useEmail}</button>
      </div> : null}
      <form action={dispatch} className="space-y-3">
        {google ? <input type="hidden" name="googleTicket" value={google.ticket} /> : null}
        {google?.files ? <input type="hidden" name="guardarEnDrive" value="yes" /> : null}
        {/* Código de referido oculto (v3 §11) */}
        {referralCode ? <input type="hidden" name="ref" value={referralCode} /> : null}
        <div>
          <label className="mb-1 block text-xs font-medium text-ink-soft" htmlFor="registro-nombre">
            {texts.name}
          </label>
          <Input
            id="registro-nombre"
            type="text"
            name="nombre"
            required
            placeholder={texts.namePlaceholder}
            autoComplete="name"
          />
        </div>
        {google ? null : <div>
          <label className="mb-1 block text-xs font-medium text-ink-soft" htmlFor="registro-email">
            {texts.email}
          </label>
          <Input
            id="registro-email"
            type="email"
            name="email"
            required
            placeholder={texts.emailPlaceholder}
            autoComplete="email"
          />
        </div>}
        <div>
          <label className="mb-1 block text-xs font-medium text-ink-soft" htmlFor="registro-password">
            {google ? googleText.create.password : texts.password}{' '}
            <span className="font-normal">{texts.passwordHint}</span>
          </label>
          <Input
            id="registro-password"
            type="password"
            name="password"
            required
            minLength={10}
            placeholder={texts.passwordPlaceholder}
            autoComplete="new-password"
          />
          {google ? <p className="mt-1 text-xs text-ink-soft">{googleText.create.passwordNote}</p> : null}
        </div>
        {desktopEdition ? null : <div>
          <span className="mb-1 block text-xs font-medium text-ink-soft">Celular (con indicativo del país)</span>
          <PhoneInput
            dialCode={phone.dialCode}
            number={phone.number}
            onChange={setPhone}
            hiddenNameDialCode="lada"
            hiddenNameNumber="telefono"
            placeholder="Número de celular"
          />
        </div>}

        <label className="flex items-start gap-2 pt-1 text-sm text-ink-soft">
          <input type="checkbox" name="terminos" required className="mt-0.5 accent-primary" />
          <span>
            {texts.terms.before}
            <Link href="/legal/terminos" target="_blank" className="font-medium text-primary dark:text-accent-2 hover:underline">
              {texts.terms.terms}
            </Link>
            {texts.terms.between}
            <Link href="/legal/privacidad/plataforma" target="_blank" className="font-medium text-primary dark:text-accent-2 hover:underline">
              {texts.terms.privacy}
            </Link>
            {texts.terms.after}
          </span>
        </label>

        {state.error ? <p role="alert" className="text-sm text-danger">{state.error}</p> : null}

        <Button type="submit" size="lg" disabled={pending} className="w-full">
          {pending ? texts.submitting : texts.submit}
        </Button>
      </form>
      </>}

      {saving ? null : <>
      {desktopEdition ? <>
        <p className="mt-4 rounded-lg bg-bg p-3 text-xs text-ink-soft">{texts.localNote}</p>
        {/* La copia en Drive la guía el recorrido de bienvenida; aquí solo queda traer una consulta que ya existe. */}
        <Link href="/sincronizacion?recuperar=1" className="mt-3 block text-center text-xs font-medium text-accent-strong underline">{texts.otherPc}</Link>
      </> : null}

      <p className="mt-4 text-center text-sm text-ink-soft">
        {texts.haveAccount}{' '}
        <Link href="/login" className="font-medium text-primary dark:text-accent-2 hover:underline">
          {texts.signIn}
        </Link>
      </p>
      </>}
    </div>
  );
}
