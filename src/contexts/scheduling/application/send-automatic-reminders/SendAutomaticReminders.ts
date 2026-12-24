import type { AutomaticReminderRepository } from '../../domain/repositories/AutomaticReminderRepository';

/** Horas que se esperan tras una sesión sin pagar antes de recordar el pago. */
export const PAYMENT_REMINDER_AFTER_HOURS = 24;
const HOUR_MS = 60 * 60 * 1000;

export interface AutomaticRemindersConfiguration {
  /** Horas de anticipación del recordatorio de sesión. */
  sessionReminderHours: number;
  /** El profesional también quiere recordar los pagos pendientes. */
  paymentReminders: boolean;
}

/**
 * Pasada de recordatorios automáticos del programa de PC: se ejecuta cada pocos minutos
 * mientras está abierto. No envía nada si el profesional no lo activó. Cada cita recibe un
 * recordatorio de sesión por fecha y, como mucho, uno de pago.
 */
export class SendAutomaticReminders {
  public constructor(
    private readonly reminders: AutomaticReminderRepository,
    private readonly sendSession: (bookingId: string) => Promise<void>,
    private readonly sendPayment: (bookingId: string) => Promise<void>,
  ) {}

  public async run(
    configuration: AutomaticRemindersConfiguration,
    now: Date = new Date(),
  ): Promise<{ sessions: number; payments: number }> {
    const since = await this.reminders.enabledSince();
    if (since === null) return { sessions: 0, payments: 0 };

    const sessions = await this.sendEach(
      await this.reminders.sessionsToRemind(now, configuration.sessionReminderHours),
      this.sendSession,
    );
    if (!configuration.paymentReminders) return { sessions, payments: 0 };

    const endedUntil = new Date(now.getTime() - PAYMENT_REMINDER_AFTER_HOURS * HOUR_MS).toISOString();
    const payments = await this.sendEach(
      await this.reminders.paymentsToRemind(since, endedUntil),
      this.sendPayment,
    );
    return { sessions, payments };
  }

  private async sendEach(bookingIds: string[], send: (bookingId: string) => Promise<void>): Promise<number> {
    let sent = 0;
    for (const bookingId of bookingIds) {
      try {
        await send(bookingId);
        sent += 1;
      } catch {
        // Una cita con un problema no detiene las demás; se reintenta en la siguiente pasada.
      }
    }
    return sent;
  }
}
