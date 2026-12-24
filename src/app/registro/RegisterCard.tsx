'use client';

import Link from 'next/link';
import { useActionState, useState } from 'react';
import { UserCheck } from 'lucide-react';
import { LogoMark } from '@/components/Logo';
import { PhoneInput } from '@/components/PhoneInput';
import { Button, Input } from '@/components/ui';
import { useLanguage } from '@/components/language/LanguageProvider';
import { registerAction, type RegisterFormState } from './actions';
import { registerTexts } from './registerTexts';

const INITIAL: RegisterFormState = {};

export function RegisterCard({ referralCode = '', desktopEdition = false }: { referralCode?: string; desktopEdition?: boolean }) {
  const [state, dispatch, pending] = useActionState(registerAction, INITIAL);
  const [phone, setPhone] = useState({ dialCode: '+57', number: '' });
  // El inglés es del programa de PC; la web se lee siempre en español.
  const texts = registerTexts[useLanguage().language];

  return (
    <div className="w-full max-w-md rounded-card border border-line bg-surface p-8 shadow-card">
      <div className="mb-6 text-center">
        <div className="flex items-center justify-center gap-2">
          <LogoMark size={30} />
          <p className="text-2xl font-bold tracking-tight text-ink">
            escucha<span className="text-primary dark:text-accent-2">interna</span>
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

      <form action={dispatch} className="space-y-3">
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
        <div>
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
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-ink-soft" htmlFor="registro-password">
            {texts.password}{' '}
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
    </div>
  );
}
