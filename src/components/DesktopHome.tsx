import Link from 'next/link';
import { ArrowRight, CalendarDays, FileText, LockKeyhole, Palette } from 'lucide-react';
import { Wordmark } from '@/components/Logo';
import { ThemeToggle } from '@/components/ThemeToggle';
import { AppearanceSettings } from '@/components/appearance/AppearanceSettings';
import { LanguageChoice } from '@/components/language/LanguageChoice';
import { PROJECT_LINKS } from '@/components/project/projectLinks';
import { DEFAULT_LANGUAGE, type Language } from '@/shared/domain/language';
import { desktopHomeTexts } from './desktopHomeTexts';

const FEATURE_ICONS = [CalendarDays, FileText, LockKeyhole];

export function DesktopHome({ authenticated, language = DEFAULT_LANGUAGE }: { authenticated: boolean; language?: Language }) {
  const texts = desktopHomeTexts[language];
  return (
    <main className="ei-home min-h-screen bg-bg px-6 py-8 text-ink sm:px-12">
      <div className="mx-auto max-w-6xl">
        <header className="flex items-center justify-between gap-4">
          <div className="logo-echo flex items-center gap-2"><span className="text-2xl"><Wordmark /></span><span className="rounded-md border border-line px-2 py-0.5 text-xs font-semibold text-ink-soft">{texts.edition}</span></div>
          <ThemeToggle variant="icon" />
        </header>
        <div className="ei-route-enter grid items-center gap-12 py-14 lg:grid-cols-[1.1fr_0.9fr] lg:py-20">
          <section>
            <h1 className="font-display text-5xl leading-[1.1] sm:text-6xl">{texts.headline}<br />{texts.headlineAccent}</h1>
            <p className="mt-6 max-w-md text-base leading-relaxed text-ink-soft">{texts.lead}</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href={authenticated ? '/inicio' : '/registro'} className="ei-button inline-flex items-center gap-3 rounded-xl bg-primary px-5 py-3 text-sm font-semibold text-white hover:bg-primary-dark">{authenticated ? texts.open : texts.create}<ArrowRight size={17} aria-hidden="true" /></Link>
              {!authenticated ? <Link href="/login" className="ei-button rounded-xl border border-line bg-surface px-5 py-3 text-sm font-medium">{texts.signIn}</Link> : null}
            </div>
            <p className="mt-4 text-xs text-ink-soft">{texts.facts}</p>
            <Link href="/sincronizacion" className="mt-5 inline-flex items-center gap-2 text-sm font-medium text-accent-strong hover:underline">{texts.otherPc} <ArrowRight size={14} aria-hidden="true" /></Link>
            {/* El idioma se puede elegir antes de crear la cuenta; el recorrido lo vuelve a ofrecer. */}
            <div className="mt-8 max-w-md"><LanguageChoice showHint={false} name="home-language" /></div>
          </section>
          <div className="relative">
            <AppearanceSettings compact simple />
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          {texts.features.map(({ title, text }, index) => { const Icon = FEATURE_ICONS[index]; return <section key={title} className="ei-card flex gap-4 rounded-card border border-line bg-surface/80 p-5"><span className="ei-icon-tile"><Icon size={20} aria-hidden="true" /></span><div><h2 className="text-sm font-semibold">{title}</h2><p className="mt-1 text-xs leading-relaxed text-ink-soft">{text}</p></div></section>; })}
        </div>
        <div aria-hidden="true" className="ei-franja mt-14" />
        <footer className=" flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-line py-5 text-xs text-ink-soft">
          <span>{texts.license}</span><Link href="/legal/terminos" className="hover:underline">{texts.terms}</Link><Link href="/legal/privacidad" className="hover:underline">{texts.privacy}</Link>
          <a href={PROJECT_LINKS.support} target="_blank" rel="noopener noreferrer" className="font-semibold text-accent-strong hover:underline">{texts.support}</a>
          <span className="ml-auto inline-flex items-center gap-2"><Palette size={13} aria-hidden="true" /> {texts.made}</span>
        </footer>
      </div>
    </main>
  );
}
