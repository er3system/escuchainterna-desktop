import Link from 'next/link';
import { Bell, CalendarDays, ChevronRight, Cloud, FileSignature, FileText, HardDrive, LogOut, Palette, Plug, ShieldCheck, Upload, UserRound } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { Badge, PageHeader } from '@/components/ui';
import { SqlitePersonalProviderRepository } from '@/contexts/practitioner/infrastructure/persistence/SqlitePersonalProviderRepository';
import { CalendarOwnerMessage } from '@/contexts/practitioner/application/google-calendar/GoogleCalendarMessages';
import { createGoogleCalendarConsultation } from '@/contexts/practitioner/infrastructure/google-calendar/createGoogleCalendarConsultation';
import { createConnectCalendarFeed } from '@/contexts/practitioner/infrastructure/calendar-feed/createCalendarSync';
import { desktopDataLocations } from '@/shared/infrastructure/config/desktopEdition';
import { LanguageChoice } from '@/components/language/LanguageChoice';
import { requestLanguage } from '@/shared/infrastructure/i18n/requestLanguage';
import { StorageUsageCard } from './StorageUsageCard';
import { logoutAction } from './actions';
import { desktopSettingsTexts } from './desktopSettingsTexts';

interface SettingsLink { href: string; icon: LucideIcon; title: string; description: string }

/**
 * Ajustes del programa de PC (docs/desktop-simple.md): tres bloques. Lo que necesita
 * internet vive en un solo lugar («Conexiones») y lo que es de equipos o de la plataforma
 * web (asistentes, suscripción) no se ofrece.
 */
export async function DesktopSettings({ ownerUserId, storage }: { ownerUserId: string; storage: { usedBytes: number; limitBytes: number | null } | null }) {
  const providers = new SqlitePersonalProviderRepository();
  const calendarOwner = new CalendarOwnerMessage(ownerUserId);
  const [ai, email, calendar, calendarFeed, language] = await Promise.all([
    providers.activeAi(ownerUserId),
    providers.find(ownerUserId, 'resend'),
    createGoogleCalendarConsultation().summary(calendarOwner),
    createConnectCalendarFeed().status(calendarOwner.owner),
    requestLanguage(),
  ]);
  const texts = desktopSettingsTexts[language];
  const localData = desktopDataLocations();
  const consultation: SettingsLink[] = [
    { href: '/configuracion/perfil', icon: UserRound, ...texts.links.profile },
    { href: '/agenda/configuracion', icon: CalendarDays, ...texts.links.calendars },
    { href: '/configuracion/plantillas', icon: FileText, ...texts.links.templates },
    { href: '/configuracion/consentimiento', icon: FileSignature, ...texts.links.consent },
    { href: '/pacientes/importar', icon: Upload, ...texts.links.importPatients },
    // Los recordatorios solo salen por correo: se ofrecen cuando el correo está conectado.
    ...(email ? [{ href: '/configuracion/recordatorios', icon: Bell, ...texts.links.reminders }] : []),
  ];
  const program: SettingsLink[] = [
    { href: '/configuracion/apariencia', icon: Palette, ...texts.links.appearance },
    { href: '/configuracion/sincronizacion', icon: Cloud, ...texts.links.backup },
    { href: '/configuracion/seguridad', icon: ShieldCheck, ...texts.links.security },
  ];
  const connections = [
    { name: texts.ai, connected: Boolean(ai) },
    { name: texts.email, connected: Boolean(email) },
    { name: 'Google Calendar', connected: calendar.connected || calendarFeed.connected },
  ];

  return (
    <div>
      <PageHeader
        title={texts.title}
        subtitle={texts.subtitle}
        actions={<form action={logoutAction}><button type="submit" className="inline-flex items-center gap-2 rounded-lg border border-line bg-surface px-4 py-2 text-sm font-medium text-danger transition hover:bg-danger-soft"><LogOut size={15} aria-hidden="true" /> {texts.signOut}</button></form>}
      />

      <SettingsGroup title={texts.consultation} links={consultation} />
      <SettingsGroup title={texts.program} links={program}>
        {/* El idioma se cambia aquí mismo: una elección entre dos no necesita pantalla propia. */}
        <section aria-label={texts.language} data-language-setting className="mt-3 rounded-card border border-line bg-surface p-5 shadow-card"><LanguageChoice name="settings-language" /></section>
      </SettingsGroup>

      <section className="mb-8" aria-labelledby="settings-connections">
        <h2 id="settings-connections" className="mb-1 font-display text-lg font-bold">{texts.connections}</h2>
        <p className="mb-3 text-sm text-ink-soft">{texts.connectionsHint}</p>
        <Link href="/configuracion/integraciones" className="ei-card ei-button group flex flex-wrap items-center gap-4 rounded-card border border-line bg-surface p-5 shadow-card transition hover:border-primary">
          <span className="ei-icon-tile"><Plug size={18} /></span>
          <ul className="flex flex-1 flex-wrap gap-x-6 gap-y-2 text-sm">
            {connections.map(connection => <li key={connection.name} className="flex items-center gap-2"><span className="font-medium text-ink">{connection.name}</span><Badge tone={connection.connected ? 'success' : 'neutral'}>{connection.connected ? texts.connected : texts.notConnected}</Badge></li>)}
          </ul>
          <ChevronRight size={16} className="text-ink-soft transition group-hover:text-primary" />
        </Link>
      </section>

      {storage ? <div className="mb-6 grid"><StorageUsageCard usedBytes={storage.usedBytes} limitBytes={storage.limitBytes} planName="Edición PC" desktopEdition texts={texts.storage} /></div> : null}

      <details className="rounded-card border border-line bg-surface p-5 text-sm text-ink-soft">
        <summary className="flex cursor-pointer items-center gap-2 font-semibold text-ink"><HardDrive size={17} aria-hidden="true" /> {texts.data.summary}</summary>
        <p className="mt-3">{texts.data.lead}</p>
        <dl className="mt-3 space-y-2 text-xs">
          <div><dt className="font-semibold text-ink">{texts.data.database}</dt><dd className="mt-1 break-all font-mono">{localData.databaseDirectory}</dd></div>
          <div><dt className="font-semibold text-ink">{texts.data.uploads}</dt><dd className="mt-1 break-all font-mono">{localData.uploadsDirectory}</dd></div>
        </dl>
        <p className="mt-4">{texts.data.backup}</p>
        <p className="mt-2 text-xs">{texts.data.catalogs}</p>
      </details>
    </div>
  );
}

function SettingsGroup({ title, links, children }: { title: string; links: SettingsLink[]; children?: React.ReactNode }) {
  return (
    <section className="mb-8">
      <h2 className="mb-3 font-display text-lg font-bold">{title}</h2>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {links.map(({ href, icon: Icon, title: name, description }) => (
          <Link key={href} href={href} className="ei-card ei-button group rounded-card border border-line bg-surface p-5 shadow-card transition hover:border-primary">
            <div className="flex items-start justify-between"><span className="ei-icon-tile"><Icon size={18} /></span><ChevronRight size={16} className="text-ink-soft transition group-hover:text-primary" /></div>
            <h3 className="mt-3 text-sm font-semibold text-ink">{name}</h3>
            <p className="mt-1 text-xs text-ink-soft">{description}</p>
          </Link>
        ))}
      </div>
      {children}
    </section>
  );
}
