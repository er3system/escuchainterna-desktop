import type { DatabaseAdapter } from '@/shared/infrastructure/persistence/DatabaseAdapter';
import { getDatabaseAdapter } from '@/shared/infrastructure/persistence/SqliteAdapter';
import type { AutomaticReminderRepository } from '../../domain/repositories/AutomaticReminderRepository';

/** Paciente al que de verdad le puede llegar un recordatorio por correo. */
const REACHABLE = `p.owner_user_id = b.owner_user_id AND p.archived = 0
  AND p.reminders_email != 0 AND p.email LIKE '%_@_%'`;

export class SqliteAutomaticReminderRepository implements AutomaticReminderRepository {
  public constructor(
    private readonly ownerUserId: string,
    private readonly db: DatabaseAdapter = getDatabaseAdapter(),
  ) {}

  public async enabledSince(): Promise<string | null> {
    const row = await this.db.queryRow<{ enabled_since: string }>(
      'SELECT enabled_since FROM automatic_reminders WHERE owner_user_id = ?',
      [this.ownerUserId],
    );
    return row?.enabled_since ?? null;
  }

  public async setEnabled(enabled: boolean, now: Date): Promise<void> {
    if (enabled) {
      await this.db.execute(
        'INSERT INTO automatic_reminders (owner_user_id, enabled_since) VALUES (?, ?) ON CONFLICT(owner_user_id) DO NOTHING',
        [this.ownerUserId, now.toISOString()],
      );
      return;
    }
    await this.db.execute('DELETE FROM automatic_reminders WHERE owner_user_id = ?', [this.ownerUserId]);
  }

  public async sessionsToRemind(now: Date, hoursBefore: number): Promise<string[]> {
    const windowMs = (hoursBefore > 0 ? hoursBefore : 24) * 60 * 60 * 1000;
    // Si ya salió un correo sobre la cita con la ventana abierta (se agendó, se reagendó o se
    // recordó a mano), el paciente está avisado. Un recordatorio de una fecha anterior no cuenta.
    const rows = await this.db.query<{ id: string; start_at: string; last_email: string | null }>(
      `SELECT b.id, b.start_at,
              (SELECT MAX(o.created_at) FROM outbox_messages o
                WHERE o.booking_id = b.id AND o.channel = 'email' AND o.status != 'omitido'
                  AND o.template IN ('sesion_agendada', 'sesion_reagendada', 'recordatorio_sesion')) AS last_email
         FROM bookings b JOIN patients p ON p.id = b.patient_id
        WHERE b.owner_user_id = ? AND b.status IN ('agendada', 'confirmada')
          AND b.start_at > ? AND b.start_at <= ? AND ${REACHABLE}
        ORDER BY b.start_at`,
      [this.ownerUserId, now.toISOString(), new Date(now.getTime() + windowMs).toISOString()],
    );
    return rows
      .filter((row) => row.last_email === null || Date.parse(row.last_email) < Date.parse(row.start_at) - windowMs)
      .map((row) => row.id);
  }

  public async paymentsToRemind(endedFrom: string, endedUntil: string): Promise<string[]> {
    const rows = await this.db.query<{ id: string }>(
      `SELECT b.id FROM bookings b JOIN patients p ON p.id = b.patient_id
        WHERE b.owner_user_id = ? AND b.status = 'completada' AND b.payment_status = 'pendiente'
          AND b.price > 0 AND b.end_at >= ? AND b.end_at <= ? AND ${REACHABLE}
          AND NOT EXISTS (SELECT 1 FROM outbox_messages o
                           WHERE o.booking_id = b.id AND o.channel = 'email'
                             AND o.template = 'recordatorio_pago' AND o.status != 'omitido')
        ORDER BY b.end_at`,
      [this.ownerUserId, endedFrom, endedUntil],
    );
    return rows.map((row) => row.id);
  }
}
