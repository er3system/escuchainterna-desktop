import { GetPaymentReminderTemplate } from '@/contexts/billing/application/get-payment-reminder-template/GetPaymentReminderTemplate';
import { ListPayments } from '@/contexts/billing/application/list-payments/ListPayments';
import { ListPaymentsQuery } from '@/contexts/billing/application/list-payments/ListPaymentsQuery';
import { SqliteBillingProfileRepository } from '@/contexts/billing/infrastructure/persistence/SqliteBillingProfileRepository';
import { SqlitePaymentReminderTemplateRepository } from '@/contexts/billing/infrastructure/persistence/SqlitePaymentReminderTemplateRepository';
import { SqlitePaymentsLedger } from '@/contexts/billing/infrastructure/persistence/SqlitePaymentsLedger';
import { SqliteAutomaticReminderRepository } from '@/contexts/scheduling/infrastructure/persistence/SqliteAutomaticReminderRepository';
import { requireDataOwnerUserId } from '@/shared/infrastructure/auth/dataOwner';
import { PageHeader } from '@/components/ui';
import { isDesktopEdition, locallyRecordedMessageChannels } from '@/shared/infrastructure/config/desktopEdition';
import { AutoRemindersToggle } from './AutoRemindersToggle';
import { PaymentsFilters } from './PaymentsFilters';
import { PaymentsSummary } from './PaymentsSummary';
import { PaymentsTable } from './PaymentsTable';

function single(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default async function PagosPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const ownerUserId = await requireDataOwnerUserId();
  const params = await searchParams;
  const query = ListPaymentsQuery.fromPrimitives({
    onlyCompleted: single(params.completadas),
    paymentStatus: single(params.estado),
    fromDate: single(params.desde),
    toDate: single(params.hasta),
    tags: single(params.tags),
    text: single(params.q),
  });

  const listPayments = new ListPayments(new SqlitePaymentsLedger(ownerUserId));
  const page = await listPayments.list(query);
  const knownTags = await listPayments.knownTags();
  const profile = await new SqliteBillingProfileRepository(ownerUserId).findCurrent();
  const currency = profile?.currency ?? 'MXN';
  const reminderTemplate = await new GetPaymentReminderTemplate(
    new SqlitePaymentReminderTemplateRepository(ownerUserId),
  ).get();

  // Programa de PC (docs/desktop-simple.md): sin correo conectado no sale ningún aviso,
  // así que no se ofrecen recordatorios ni recibos; con correo, van por ese correo.
  const desktop = isDesktopEdition();
  const mail = desktop && !(await locallyRecordedMessageChannels(ownerUserId)).includes('email');

  const automaticOff = mail && (await new SqliteAutomaticReminderRepository(ownerUserId).enabledSince()) === null;

  return (
    <div>
      <PageHeader
        title={desktop ? 'Cobros' : 'Pagos'}
        subtitle={desktop ? 'Qué sesiones están pagadas y cuáles faltan por cobrar' : 'Estado de cobro de tus sesiones'}
        actions={
          desktop && !mail ? undefined : (
            <AutoRemindersToggle
              initialEnabled={profile?.autoPaymentReminders ?? true}
              templateName={reminderTemplate.name}
              templateBody={reminderTemplate.body}
              channel={desktop ? 'correo' : 'WhatsApp'}
              automaticOff={automaticOff}
            />
          )
        }
      />

      <PaymentsSummary
        collected={page.collectedByCurrency}
        pending={page.pendingByCurrency}
        profileCurrency={currency}
      />

      <PaymentsFilters knownTags={knownTags} />

      <PaymentsTable entries={page.entries} knownTags={knownTags} nowIso={new Date().toISOString()} simple={desktop} mail={mail} />
    </div>
  );
}
