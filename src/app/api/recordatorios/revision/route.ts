import { SendPaymentReminder } from '@/contexts/billing/application/send-payment-reminder/SendPaymentReminder';
import { SendPaymentReminderMessage } from '@/contexts/billing/application/send-payment-reminder/SendPaymentReminderMessage';
import { OutboxPaymentReminderSender } from '@/contexts/billing/infrastructure/notifications/OutboxPaymentReminderSender';
import { StubPaymentLinkProvider } from '@/contexts/billing/infrastructure/payments/StubPaymentLinkProvider';
import { SqliteBillingProfileRepository } from '@/contexts/billing/infrastructure/persistence/SqliteBillingProfileRepository';
import { SqlitePaymentReminderTemplateRepository } from '@/contexts/billing/infrastructure/persistence/SqlitePaymentReminderTemplateRepository';
import { SqlitePaymentsLedger } from '@/contexts/billing/infrastructure/persistence/SqlitePaymentsLedger';
import { SqlitePractitionerProfileRepository } from '@/contexts/practitioner/infrastructure/persistence/SqlitePractitionerProfileRepository';
import { SendAutomaticReminders } from '@/contexts/scheduling/application/send-automatic-reminders/SendAutomaticReminders';
import { createSchedulingUseCases } from '@/contexts/scheduling/infrastructure/createSchedulingUseCases';
import { SqliteAutomaticReminderRepository } from '@/contexts/scheduling/infrastructure/persistence/SqliteAutomaticReminderRepository';
import { getActiveAppSessionContext, ownerCanActuallyCharge } from '@/shared/infrastructure/auth/dataOwner';
import { isDesktopEdition, locallyRecordedMessageChannels } from '@/shared/infrastructure/config/desktopEdition';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Una pasada a la vez por profesional: dos a la vez podrían avisar dos veces. */
const running = new Set<string>();

/**
 * Recordatorios automáticos del programa de PC. Los pide la propia consulta cada pocos minutos
 * mientras está abierta (`AutomaticReminders`); solo envía si el profesional lo activó y tiene
 * su correo conectado.
 */
export async function POST(request: Request): Promise<Response> {
  const context = await getActiveAppSessionContext();
  if (!context) return new Response('No autorizado', { status: 401 });
  if (!isDesktopEdition() || context.isAssistant || context.role === 'professor') {
    return new Response('No autorizado', { status: 403 });
  }
  const origin = process.env.APP_URL ?? '';
  if (
    !/^http:\/\/127\.0\.0\.1:\d+$/.test(origin) ||
    request.headers.get('host') !== new URL(origin).host ||
    request.headers.get('origin') !== origin ||
    request.headers.get('x-escucha-reminders') !== '1'
  ) {
    return new Response('Solicitud no autorizada', { status: 403 });
  }

  const owner = context.userId;
  const nothing = { sessions: 0, payments: 0 };
  if (running.has(owner)) return Response.json(nothing);
  running.add(owner);
  try {
    if ((await locallyRecordedMessageChannels(owner)).includes('email')) return Response.json(nothing);
    const profile = await new SqlitePractitionerProfileRepository().findByUserId(owner);
    if (!profile) return Response.json(nothing);
    const payment = new SendPaymentReminder(
      new SqlitePaymentsLedger(owner),
      new SqliteBillingProfileRepository(owner),
      new StubPaymentLinkProvider(),
      new OutboxPaymentReminderSender(owner),
      new SqlitePaymentReminderTemplateRepository(owner),
    );
    const result = await new SendAutomaticReminders(
      new SqliteAutomaticReminderRepository(owner),
      (bookingId) => createSchedulingUseCases(owner).sendSessionReminder.send(bookingId),
      (bookingId) => payment.send(new SendPaymentReminderMessage({ bookingId })),
    ).run({
      sessionReminderHours: profile.sessionReminderHours,
      paymentReminders: profile.autoPaymentReminders && (await ownerCanActuallyCharge(owner)),
    });
    return Response.json(result, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch {
    return new Response('No se pudieron revisar los recordatorios.', { status: 503 });
  } finally {
    running.delete(owner);
  }
}
