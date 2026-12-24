import { DatabaseSync } from 'node:sqlite';
import { beforeEach, describe, expect, it } from 'vitest';
import { SendAutomaticReminders } from '@/contexts/scheduling/application/send-automatic-reminders/SendAutomaticReminders';
import { SqliteAutomaticReminderRepository } from '@/contexts/scheduling/infrastructure/persistence/SqliteAutomaticReminderRepository';
import type { DatabaseAdapter } from '@/shared/infrastructure/persistence/DatabaseAdapter';
import { runMigrations } from '@/shared/infrastructure/persistence/migrations';

const NOW = new Date('2026-12-24T12:00:00.000Z');
const at = (hours: number) => new Date(NOW.getTime() + hours * 3_600_000).toISOString();

let db: DatabaseSync;
let repository: SqliteAutomaticReminderRepository;
let sent: string[];

/** Inserta una fila rellenando las columnas obligatorias que la prueba no menciona. */
function insert(table: string, values: Record<string, string | number | null>) {
  const columns = db.prepare(`PRAGMA table_info(${table})`).all() as { name: string; notnull: number; dflt_value: unknown; type: string }[];
  const row: Record<string, string | number | null> = {};
  for (const column of columns) {
    if (column.name in values) row[column.name] = values[column.name];
    else if (column.notnull && column.dflt_value === null) row[column.name] = column.type === 'TEXT' ? '' : 0;
  }
  const names = Object.keys(row);
  db.prepare(`INSERT INTO ${table} (${names.join(',')}) VALUES (${names.map(() => '?').join(',')})`).run(...Object.values(row));
}
const patient = (id: string, extra = {}) =>
  insert('patients', { id, owner_user_id: 'yo', full_name: id, email: `${id}@example.test`, ...extra });
const booking = (id: string, patientId: string, start: number, extra = {}) =>
  insert('bookings', { id, owner_user_id: 'yo', patient_id: patientId, agenda_id: `agenda-${id}`, start_at: at(start), end_at: at(start + 1), price: 500, status: 'agendada', created_at: at(-500), ...extra });
const email = (bookingId: string, template: string, hours: number, status = 'enviado') =>
  insert('outbox_messages', { id: `${bookingId}-${template}-${hours}`, channel: 'email', template, booking_id: bookingId, status, created_at: at(hours), owner_user_id: 'yo' });

beforeEach(() => {
  db = new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys = OFF');
  runMigrations(db);
  db.exec('PRAGMA foreign_keys = OFF');
  const adapter = {
    query: async (sql: string, params: never[] = []) => db.prepare(sql).all(...params),
    queryRow: async (sql: string, params: never[] = []) => db.prepare(sql).get(...params) ?? null,
    execute: async (sql: string, params: never[] = []) => db.prepare(sql).run(...params),
  } as unknown as DatabaseAdapter;
  repository = new SqliteAutomaticReminderRepository('yo', adapter);
  sent = [];
});

const run = (paymentReminders = true) =>
  new SendAutomaticReminders(
    repository,
    async (id) => void sent.push(`sesion:${id}`),
    async (id) => void sent.push(`pago:${id}`),
  ).run({ sessionReminderHours: 24, paymentReminders }, NOW);

describe('recordatorios automáticos del programa de PC', () => {
  it('nacen apagados: sin activarlos no sale nada', async () => {
    patient('ana');
    booking('b1', 'ana', 5);
    expect(await run()).toEqual({ sessions: 0, payments: 0 });
    expect(sent).toEqual([]);
  });

  it('avisa una vez de las citas dentro de la ventana y no repite a quien ya fue avisado', async () => {
    await repository.setEnabled(true, NOW);
    patient('ana');
    booking('pronto', 'ana', 5);
    booking('lejos', 'ana', 30);
    booking('empezada', 'ana', -0.5);
    booking('cancelada', 'ana', 5, { status: 'cancelada' });
    booking('avisada', 'ana', 5);
    email('avisada', 'recordatorio_sesion', -1);
    booking('recien-agendada', 'ana', 5);
    email('recien-agendada', 'sesion_agendada', -2);
    // Se movió de fecha: el aviso de la fecha anterior no vale para la nueva.
    booking('movida', 'ana', 6);
    email('movida', 'recordatorio_sesion', -100);
    booking('ajena', 'ana', 5, { owner_user_id: 'otra' });
    await run();
    expect(sent).toEqual(['sesion:pronto', 'sesion:movida']);
  });

  it('no escribe a quien no tiene correo, no quiere recordatorios o está archivado', async () => {
    await repository.setEnabled(true, NOW);
    patient('sin-correo', { email: '' });
    patient('no-quiere', { reminders_email: 0 });
    patient('archivado', { archived: 1 });
    for (const id of ['sin-correo', 'no-quiere', 'archivado']) booking(`b-${id}`, id, 5);
    await run();
    expect(sent).toEqual([]);
  });

  it('recuerda un pago un día después, una sola vez y nunca de antes de activarlo', async () => {
    await repository.setEnabled(true, new Date(at(-72)));
    patient('ana');
    const done = { status: 'completada', payment_status: 'pendiente' };
    booking('toca', 'ana', -48, done);
    booking('aun-no', 'ana', -5, done);
    booking('anterior', 'ana', -100, done);
    booking('pagada', 'ana', -48, { ...done, payment_status: 'pagada' });
    booking('gratis', 'ana', -48, { ...done, price: 0 });
    booking('recordada', 'ana', -48, done);
    email('recordada', 'recordatorio_pago', -20);
    await run(false);
    expect(sent).toEqual([]);
    await run();
    expect(sent).toEqual(['pago:toca']);
  });

  it('volver a guardar los ajustes no mueve la fecha de activación; apagar la borra', async () => {
    await repository.setEnabled(true, new Date(at(-72)));
    await repository.setEnabled(true, NOW);
    expect(await repository.enabledSince()).toBe(at(-72));
    await repository.setEnabled(false, NOW);
    expect(await repository.enabledSince()).toBeNull();
  });
});
