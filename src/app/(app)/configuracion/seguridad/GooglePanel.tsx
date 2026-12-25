'use client';

import { useActionState, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { LogIn } from 'lucide-react';
import { Button, Card, Input } from '@/components/ui';
import { useLanguage } from '@/components/language/LanguageProvider';
import type { GoogleIdentity } from '@/components/desktop/desktopBridge';
import { GoogleButton, useGoogle } from '@/app/login/GoogleAccess';
import { googleTexts } from '@/app/login/googleTexts';
import { linkGoogleAccountAction, unlinkGoogleAccountAction, type GoogleLinkState } from './googleActions';

const INITIAL: GoogleLinkState = {};

/** Vincular o quitar «Continuar con Google» en una cuenta que ya existe. */
export function GooglePanel({ linkedEmail }: { linkedEmail: string | null }) {
  const texts = googleTexts[useLanguage().language];
  const router = useRouter();
  const google = useGoogle();
  const [identity, setIdentity] = useState<GoogleIdentity | null>(null);
  const [error, setError] = useState('');
  const [link, linkDispatch, linking] = useActionState(linkGoogleAccountAction, INITIAL);
  const [unlink, unlinkDispatch, unlinking] = useActionState(unlinkGoogleAccountAction, INITIAL);
  useEffect(() => { if (link.ok || unlink.ok) { setIdentity(null); router.refresh(); } }, [link, unlink, router]);

  async function ask(): Promise<void> {
    setError('');
    try { setIdentity(await google.ask()); } catch { setError(texts.failed); }
  }

  // Sin Google en este instalador solo queda poder quitar lo que ya estaba vinculado.
  if (!google.available && !linkedEmail) return null;
  const password = <Input type="password" name="password" required aria-label={texts.security.password} placeholder={texts.security.password} autoComplete="current-password" />;
  return (
    <Card>
      <div data-google-panel>
        <h2 className="flex items-center gap-1.5 text-sm font-bold uppercase tracking-wide text-ink-soft"><LogIn size={14} aria-hidden="true" /> {texts.security.title}</h2>
        <p className="mt-1 break-words text-sm text-ink-soft">{linkedEmail ? texts.security.on(linkedEmail) : texts.security.off}</p>
        {linkedEmail ? (
          <form action={unlinkDispatch} className="mt-3 space-y-3">
            {link.ok ? <p role="status" className="rounded-lg bg-success-soft px-3 py-2 text-sm text-success">{texts.security.linked}</p> : null}
            {password}
            {unlink.error ? <p role="alert" className="text-sm text-danger">{unlink.error}</p> : null}
            <Button type="submit" variant="outline" disabled={unlinking}>{unlinking ? texts.security.saving : texts.security.unlink}</Button>
          </form>
        ) : identity ? (
          <form action={linkDispatch} className="mt-3 space-y-3">
            <p className="break-words text-sm text-ink">{texts.security.confirm(identity.email)}</p>
            <input type="hidden" name="googleTicket" value={identity.ticket} />
            {password}
            {link.error ? <p role="alert" className="text-sm text-danger">{link.error}</p> : null}
            <div className="flex flex-wrap gap-3">
              <Button type="submit" disabled={linking}>{linking ? texts.security.saving : texts.security.submit}</Button>
              <Button type="button" variant="ghost" onClick={() => setIdentity(null)}>{texts.back}</Button>
            </div>
          </form>
        ) : (
          <div className="mt-3 max-w-sm space-y-3">
            {unlink.ok ? <p role="status" className="rounded-lg bg-success-soft px-3 py-2 text-sm text-success">{texts.security.unlinked}</p> : null}
            <GoogleButton waiting={google.waiting} label={texts.security.link} onClick={() => void ask()} onCancel={google.cancel} />
            {error ? <p role="alert" className="text-sm text-danger">{error}</p> : null}
          </div>
        )}
      </div>
    </Card>
  );
}
