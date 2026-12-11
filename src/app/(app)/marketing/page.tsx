import Link from 'next/link';
import { History } from 'lucide-react';
import { PageHeader } from '@/components/ui';
import { GetAutomations } from '@/contexts/marketing/application/get-automations/GetAutomations';
import { GetEffectiveTemplates } from '@/contexts/marketing/application/get-effective-templates/GetEffectiveTemplates';
import { RunDueAutomations } from '@/contexts/marketing/application/run-due-automations/RunDueAutomations';
import { OutboxEmailDispatcher } from '@/contexts/marketing/infrastructure/outbox/OutboxEmailDispatcher';
import { SqliteAutomationDeliveryLog } from '@/contexts/marketing/infrastructure/persistence/SqliteAutomationDeliveryLog';
import { SqliteMarketingAutomationRepository } from '@/contexts/marketing/infrastructure/persistence/SqliteMarketingAutomationRepository';
import { SqliteMessageTemplateOverrideRepository } from '@/contexts/marketing/infrastructure/persistence/SqliteMessageTemplateOverrideRepository';
import { SqliteRecipientDirectory } from '@/contexts/marketing/infrastructure/persistence/SqliteRecipientDirectory';
import { SqlitePractitionerProfileRepository } from '@/contexts/practitioner/infrastructure/persistence/SqlitePractitionerProfileRepository';
import { forbidAssistantRole, forbidProfessorRole } from '@/shared/infrastructure/auth/dataOwner';
import { resolveEmailSender } from '@/shared/infrastructure/email-themes/resolveEmailSender';
import type { EmailThemeId } from '@/shared/infrastructure/email-themes/emailThemes';
import { AutomationsPanel } from './AutomationsPanel';
import { RecipientsTable } from './RecipientsTable';
import { OptionalServiceNotice } from '@/components/desktop/OptionalServiceNotice';
import { MassEmailGuide } from '@/components/desktop/MassEmailGuide';
import { ExportContactList } from '@/contexts/marketing/application/export-contact-list/ExportContactList';
import { withoutSchedulingLink } from '@/contexts/marketing/domain/value-objects/schedulingLinkSentence';
import { isDesktopEdition, locallyRecordedMessageChannels } from '@/shared/infrastructure/config/desktopEdition';

export default async function MarketingPage() {
  await forbidProfessorRole();
  const ownerUserId = await forbidAssistantRole();

  // Programa de PC (docs/desktop-simple.md): el correo a varios pacientes es una opción.
  // Sin correo conectado no hay nada que redactar: se explica qué es y cómo empezar.
  const desktop = isDesktopEdition();
  const mail = desktop && !(await locallyRecordedMessageChannels(ownerUserId)).includes('email');
  const contactList = desktop ? await new ExportContactList(new SqliteRecipientDirectory(ownerUserId)).export() : null;
  const contactsHref = contactList ? `data:text/csv;charset=utf-8;base64,${Buffer.from(contactList.csv, 'utf8').toString('base64')}` : '';
  if (desktop && !mail) {
    return (
      <div>
        <PageHeader title="Correo a pacientes" subtitle="Un mismo mensaje para varios pacientes, cada uno en su correo." />
        <MassEmailGuide connected={false} contactsHref={contactsHref} contacts={contactList?.contacts ?? 0} />
      </div>
    );
  }

  // Automatizaciones vencidas: idempotente, corre en cada carga de /marketing.
  const profile = await new SqlitePractitionerProfileRepository().findByUserId(ownerUserId);
  const baseUrl = process.env.APP_URL ?? 'http://localhost:3000';
  try {
    await new RunDueAutomations(
      new SqliteMarketingAutomationRepository(ownerUserId),
      new SqliteRecipientDirectory(ownerUserId),
      new SqliteAutomationDeliveryLog(ownerUserId),
      new OutboxEmailDispatcher(ownerUserId),
      new SqliteMessageTemplateOverrideRepository(ownerUserId),
    ).run({
      senderName: profile?.fullName || 'Tu profesional',
      scheduleLink: desktop ? '' : `${baseUrl}/reservar/${profile?.publicSlug ?? ''}`,
    });
  } catch {
    // La carga de la página no debe romperse por una automatización.
  }

  const storedAutomations = await new GetAutomations(
    new SqliteMarketingAutomationRepository(ownerUserId),
  ).get();
  // Sin liga de reservas, lo que se ve al editar es lo que de verdad se envía.
  const automations = desktop
    ? storedAutomations.map((automation) => ({ ...automation, body: withoutSchedulingLink(automation.body) }))
    : storedAutomations;

  // El registro de envíos vive en Mensajes (un solo log): aquí solo enlazamos a las campañas.
  const segmentation = await new SqliteRecipientDirectory(ownerUserId).listForSegmentation();
  const marketingTemplates = (
    await new GetEffectiveTemplates(new SqliteMessageTemplateOverrideRepository(ownerUserId)).get()
  )
    .filter((template) => template.kind === 'marketing')
    .map((template) => (desktop ? { ...template, body: withoutSchedulingLink(template.body) } : template));
  const theme = (profile?.emailTheme || 'calido') as EmailThemeId;
  const sender = (await resolveEmailSender(ownerUserId)).sender;
  const senderName = profile?.fullName || 'Tu profesional';
  const scheduleLink = desktop ? '' : `${baseUrl}/reservar/${profile?.publicSlug ?? ''}`;

  return (
    <div>
      <PageHeader
        title={desktop ? 'Correo a pacientes' : 'Marketing'}
        subtitle={
          desktop
            ? 'Un mismo mensaje para varios pacientes, y felicitaciones de cumpleaños que salen solas mientras el programa está abierto.'
            : 'Crea campañas de correo a tus pacientes y deja andando automatizaciones de cumpleaños y reactivación.'
        }
        actions={
          <Link
            href="/mensajes?tipo=campanas"
            className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-4 py-2 text-sm font-medium text-ink transition hover:border-primary hover:text-primary"
          >
            <History size={15} /> Registro de envíos
          </Link>
        }
      />

      <div className="space-y-6">
        {desktop ? <MassEmailGuide connected contactsHref={contactsHref} contacts={contactList?.contacts ?? 0} /> : null}
        <OptionalServiceNotice ownerUserId={ownerUserId} feature="email" />
        <AutomationsPanel automations={automations} schedulingLink={!desktop} />
        <RecipientsTable
          allRecipients={segmentation}
          templates={marketingTemplates}
          theme={theme}
          sender={sender}
          senderName={senderName}
          scheduleLink={scheduleLink}
          schedulingLink={!desktop}
        />
      </div>
    </div>
  );
}
