import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { randomUUID } from 'node:crypto';

/**
 * Eliminar un paciente (papelera con plazo) contra SQLite REAL: que se lleve TODO lo suyo y
 * nada de nadie más, que se pueda recuperar tal cual, y que el borrado definitivo no deje
 * filas ni archivos. Los nombres y datos son inventados.
 */

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'escuchainterna-papelera-'));
const dbPath = path.join(tempDir, 'test.db');
const uploadsPath = path.join(tempDir, 'uploads');

type Row = Record<string, string | number | null>;

let getDb: typeof import('@/shared/infrastructure/persistence/SqliteConnection')['getDb'];
let encryptField: typeof import('@/shared/infrastructure/crypto/FieldEncryption')['encryptField'];
let SqlitePatientRepository: typeof import('@/contexts/patients/infrastructure/persistence/SqlitePatientRepository')['SqlitePatientRepository'];
let SqlitePatientTrash: typeof import('@/contexts/patients/infrastructure/persistence/SqlitePatientTrash')['SqlitePatientTrash'];
let tablesModule: typeof import('@/contexts/patients/infrastructure/persistence/patientDataTables');
let StoragePatientAttachmentDisposal: typeof import('@/contexts/patients/infrastructure/files/StoragePatientAttachmentDisposal')['StoragePatientAttachmentDisposal'];
let SqliteConsentInboxRepository: typeof import('@/contexts/clinical-records/infrastructure/persistence/SqliteConsentInboxRepository')['SqliteConsentInboxRepository'];
let DeletePatient: typeof import('@/contexts/patients/application/delete-patient/DeletePatient')['DeletePatient'];
let DeletePatientMessage: typeof import('@/contexts/patients/application/delete-patient/DeletePatientMessage')['DeletePatientMessage'];
let GetPatientDeletionSummary: typeof import('@/contexts/patients/application/get-patient-deletion-summary/GetPatientDeletionSummary')['GetPatientDeletionSummary'];
let RecoverDeletedPatient: typeof import('@/contexts/patients/application/recover-deleted-patient/RecoverDeletedPatient')['RecoverDeletedPatient'];
let PurgeDeletedPatient: typeof import('@/contexts/patients/application/purge-deleted-patient/PurgeDeletedPatient')['PurgeDeletedPatient'];
let PurgeDeletedPatientMessage: typeof import('@/contexts/patients/application/purge-deleted-patient/PurgeDeletedPatientMessage')['PurgeDeletedPatientMessage'];
let ListDeletedPatients: typeof import('@/contexts/patients/application/list-deleted-patients/ListDeletedPatients')['ListDeletedPatients'];

const OWNER = `titular-${randomUUID()}`;
const OTHER_OWNER = `colega-${randomUUID()}`;
const ORG = `org-${randomUUID()}`;
const AGENDA = `agenda-${randomUUID()}`;
const OTHER_AGENDA = `agenda-${randomUUID()}`;

/** La paciente que se elimina, con datos en todas las tablas. */
const ANA = randomUUID();
const ANA_NAME = 'Ana María Ibáñez Demo';
/** Otra paciente del mismo titular: nada suyo debe moverse. */
const BRUNO = randomUUID();
/** Paciente de otra cuenta. */
const CARLA = randomUUID();
/** Paciente institucional (de una organización). */
const DARIO = randomUUID();

const NOW = new Date('2026-11-25T15:00:00.000Z');
const PAST = '2026-11-10T15:00:00.000Z';
const FUTURE = '2026-12-02T15:00:00.000Z';
const FUTURE_2 = '2026-12-09T15:00:00.000Z';

/** Claves de las filas de Ana, por tabla: exactamente lo que debe salir de la consulta. */
const anaKeys = new Map<string, Set<string>>();

function insert(table: string, row: Row): void {
  const columns = Object.keys(row);
  getDb()
    .prepare(`INSERT INTO ${table} (${columns.join(', ')}) VALUES (${columns.map(() => '?').join(', ')})`)
    .run(...columns.map((column) => row[column] ?? null));
}

/** Inserta una fila que pertenece a Ana y la apunta para comprobar después que se fue. */
function ofAna(table: string, row: Row): void {
  insert(table, row);
  const key = String(table === 'consent_reception_codes' ? row.code : row.id);
  if (!anaKeys.has(table)) anaKeys.set(table, new Set());
  anaKeys.get(table)!.add(key);
}

function tableNames(): string[] {
  return (
    getDb()
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name")
      .all() as Array<{ name: string }>
  ).map((row) => row.name);
}

/** Toda la base, fila a fila, para comparar un antes y un después. */
function dump(): Map<string, string[]> {
  const result = new Map<string, string[]>();
  for (const table of tableNames()) {
    const rows = getDb().prepare(`SELECT * FROM ${table}`).all() as Row[];
    result.set(
      table,
      rows.map((row) => JSON.stringify(Object.fromEntries(Object.entries(row).sort(([a], [b]) => a.localeCompare(b))))).sort(),
    );
  }
  return result;
}

function count(sql: string, ...params: Array<string | number>): number {
  return Number((getDb().prepare(sql).get(...params) as { n: number }).n);
}

function foreignKeyViolations(): unknown[] {
  return getDb().prepare('PRAGMA foreign_key_check').all();
}

function writeUpload(relative: string): string {
  const absolute = path.join(uploadsPath, relative);
  fs.mkdirSync(path.dirname(absolute), { recursive: true });
  fs.writeFileSync(absolute, 'contenido de prueba');
  return absolute;
}

function consentDocument(hash: string, storedPath: string): string {
  return encryptField(JSON.stringify({ filename: 'consentimiento.pdf', mime: 'application/pdf', hash, storedPath }));
}

function useCases(owner: string = OWNER) {
  const patients = new SqlitePatientRepository(owner);
  const trash = new SqlitePatientTrash(owner, owner);
  return {
    patients,
    trash,
    summary: new GetPatientDeletionSummary(patients, trash),
    remove: new DeletePatient(patients, trash),
    recover: new RecoverDeletedPatient(trash),
    purge: new PurgeDeletedPatient(trash, new StoragePatientAttachmentDisposal()),
    list: new ListDeletedPatients(trash),
  };
}

const HASH_ARCHIVED = 'a'.repeat(64);
const HASH_PENDING = 'b'.repeat(64);
const RECEIPT_ARCHIVED = randomUUID();
const RECEIPT_PENDING = randomUUID();
const SHARED_CASE = randomUUID();
const SOLO_CASE = randomUUID();
const SHARED_RECURRENCE = randomUUID();
const BRUNO_JOINT_NOTE = randomUUID();
let anaFolder = '';
let anaReceivedFile = '';
let brunoFile = '';

function seedAna(): void {
  const at = PAST;
  const soloRecurrence = randomUUID();
  const paidBooking = randomUUID();
  const upcomingBooking = randomUUID();
  const cancelledBooking = randomUUID();
  const noteOfBooking = randomUUID();
  const record = randomUUID();
  const report = randomUUID();
  const paperConsent = randomUUID();
  const reviewedConsent = randomUUID();
  const message = randomUUID();
  const thread = randomUUID();
  const membershipShared = randomUUID();
  const template = randomUUID();

  insert('clinical_record_templates', { id: template, name: 'Plantilla propia', sections_json: '[]', created_at: at, owner_user_id: OWNER });

  ofAna('patients', { id: ANA, full_name: ANA_NAME, email: 'ana.demo@example.test', created_at: at, owner_user_id: OWNER });
  ofAna('recurrences', { id: soloRecurrence, frequency: 'semanal' });
  ofAna('bookings', { id: paidBooking, agenda_id: AGENDA, patient_id: ANA, start_at: PAST, end_at: PAST, status: 'completada', payment_status: 'pagada', recurrence_id: soloRecurrence, created_at: at, owner_user_id: OWNER });
  ofAna('bookings', { id: upcomingBooking, agenda_id: AGENDA, patient_id: ANA, start_at: FUTURE, end_at: FUTURE, recurrence_id: SHARED_RECURRENCE, created_at: at, owner_user_id: OWNER });
  ofAna('bookings', { id: cancelledBooking, agenda_id: AGENDA, patient_id: ANA, start_at: FUTURE_2, end_at: FUTURE_2, status: 'cancelada', created_at: at, owner_user_id: OWNER });
  ofAna('session_notes', { id: noteOfBooking, patient_id: ANA, booking_id: paidBooking, title: 'Sesión 1', content: encryptField('Nota de prueba'), created_at: at, updated_at: at, owner_user_id: OWNER });
  ofAna('session_notes', { id: randomUUID(), patient_id: ANA, title: 'Sesión 2', created_at: at, updated_at: at, owner_user_id: OWNER });
  ofAna('ai_interactions', { id: randomUUID(), session_note_id: noteOfBooking, kind: 'resumen', response: 'r', created_at: at, owner_user_id: OWNER });
  ofAna('supervision_session_reviews', { id: randomUUID(), session_note_id: noteOfBooking, supervisor_user_id: OTHER_OWNER, supervised_user_id: OWNER, created_at: at, updated_at: at });
  ofAna('clinical_records', { id: record, patient_id: ANA, template_id: template, title: 'Historia clínica', created_at: at, updated_at: at, owner_user_id: OWNER });
  ofAna('clinical_record_suggestions', { id: randomUUID(), record_id: record, owner_user_id: OWNER, source_note_id: noteOfBooking, suggestions_json: '[]', created_at: at });
  ofAna('diagnoses', { id: randomUUID(), patient_id: ANA, cie11_code: '6A70', cie11_title: 'Episodio depresivo', diagnosed_at: at, owner_user_id: OWNER });
  ofAna('patient_files', { id: randomUUID(), patient_id: ANA, filename: 'informe.pdf', stored_path: `${ANA}/informe.pdf`, uploaded_at: at, owner_user_id: OWNER });
  ofAna('patient_notes', { id: randomUUID(), owner_user_id: OWNER, patient_id: ANA, created_at: at });
  ofAna('patient_assessments', { id: randomUUID(), owner_user_id: OWNER, patient_id: ANA, instrument_id: 'phq9', applied_at: at });
  ofAna('family_maps', { id: randomUUID(), patient_id: ANA, owner_user_id: OWNER, created_at: at, updated_at: at });
  ofAna('patient_reports', { id: report, patient_id: ANA, owner_user_id: OWNER, title: 'Informe', created_at: at, updated_at: at });
  ofAna('report_signature_requests', { id: randomUUID(), report_id: report, patient_id: ANA, requester_user_id: OWNER, supervisor_user_id: OTHER_OWNER, organization_id: ORG, created_at: at });
  ofAna('patient_consents', { id: paperConsent, patient_id: ANA, owner_user_id: OWNER, token: randomUUID(), template_title: 'Consentimiento', template_body: 'Texto', file_path: `${ANA}/consentimiento.pdf`, created_at: at });
  ofAna('patient_consents', { id: reviewedConsent, patient_id: ANA, owner_user_id: OWNER, token: randomUUID(), template_title: 'Consentimiento recibido', template_body: 'Texto', file_path: `consentimientos/${OWNER}/${RECEIPT_ARCHIVED}/documento.pdf`, created_at: at });
  ofAna('consent_reception_codes', { code: randomUUID(), owner_user_id: OWNER, patient_id: ANA, created_at: at });
  ofAna('received_consents', { id: RECEIPT_ARCHIVED, owner_user_id: OWNER, content_hash: HASH_ARCHIVED, document_json: consentDocument(HASH_ARCHIVED, `consentimientos/${OWNER}/${RECEIPT_ARCHIVED}/documento.pdf`), received_at: at, status: 'archivado', suggested_patient_id: ANA, patient_id: ANA, consent_id: reviewedConsent });
  ofAna('received_consents', { id: RECEIPT_PENDING, owner_user_id: OWNER, content_hash: HASH_PENDING, document_json: consentDocument(HASH_PENDING, `consentimientos/${OWNER}/${RECEIPT_PENDING}/documento.pdf`), received_at: at, status: 'pendiente', suggested_patient_id: ANA });
  ofAna('outbox_messages', { id: message, channel: 'email', recipient: 'ana.demo@example.test', template: 'factura', body: 'Recibo', status: 'enviado', patient_id: ANA, created_at: at, owner_user_id: OWNER });
  ofAna('outbox_messages', { id: randomUUID(), channel: 'whatsapp', recipient: '+570000000', template: 'recordatorio_sesion', body: 'Recordatorio', status: 'omitido', booking_id: paidBooking, created_at: at, owner_user_id: OWNER });
  ofAna('invoices', { id: randomUUID(), booking_id: paidBooking, patient_id: ANA, owner_user_id: OWNER, folio: 'EI-2026-0001', amount: 100, outbox_message_id: message, sent_at: at });
  ofAna('ai_chat_threads', { id: thread, owner_user_id: OWNER, patient_id: ANA, created_at: at, updated_at: at });
  ofAna('ai_chat_messages', { id: randomUUID(), thread_id: thread, role: 'user', content: encryptField('Pregunta de prueba'), created_at: at });
  // Un caso solo suyo (se va entero) y uno compartido con Bruno (se queda, sin ella).
  ofAna('relational_cases', { id: SOLO_CASE, owner_user_id: OWNER, title: 'Caso individual', created_at: at, updated_at: at });
  ofAna('case_members', { id: randomUUID(), case_id: SOLO_CASE, patient_id: ANA, owner_user_id: OWNER, created_at: at });
  ofAna('case_session_notes', { id: randomUUID(), case_id: SOLO_CASE, owner_user_id: OWNER, title: 'Sesión del caso', created_at: at, updated_at: at });
  ofAna('case_members', { id: membershipShared, case_id: SHARED_CASE, patient_id: ANA, owner_user_id: OWNER, created_at: at });
  ofAna('case_session_notes', { id: randomUUID(), case_id: SHARED_CASE, owner_user_id: OWNER, patient_id: ANA, title: 'Individual de Ana', created_at: at, updated_at: at });
  ofAna('case_session_notes', { id: randomUUID(), case_id: SHARED_CASE, owner_user_id: OWNER, member_id: membershipShared, title: 'Individual por integrante', created_at: at, updated_at: at });
  ofAna('patient_assignments', { id: randomUUID(), patient_id: ANA, organization_id: ORG, assigned_by: OWNER, created_at: at });
  ofAna('notifications', { id: randomUUID(), recipient_user_id: OWNER, title: 'Llamar a Ana', patient_id: ANA, created_at: at });
  ofAna('notifications', { id: randomUUID(), recipient_user_id: OWNER, title: 'Revisar sesión', link: `/pacientes/${ANA}/sesiones`, created_at: at });
  // La bitácora NO es de Ana a efectos de borrado: debe quedarse.
  insert('record_access_log', { id: randomUUID(), actor_user_id: OWNER, patient_id: ANA, area: 'resumen', action: 'ver', created_at: at });

  anaFolder = path.dirname(writeUpload(`${ANA}/informe.pdf`));
  writeUpload(`${ANA}/consentimiento.pdf`);
  writeUpload(`${ANA}/suelto-que-la-base-no-conoce.txt`);
  anaReceivedFile = writeUpload(`consentimientos/${OWNER}/${RECEIPT_ARCHIVED}/documento.pdf`);
  writeUpload(`consentimientos/${OWNER}/${RECEIPT_PENDING}/documento.pdf`);
}

function seedEveryoneElse(): void {
  const at = PAST;
  for (const user of [OWNER, OTHER_OWNER]) {
    insert('users', { id: user, email: `${user}@example.test`, password_hash: 'x', created_at: at });
  }
  insert('organizations', { id: ORG, name: 'Organización Demo', slug: ORG, created_at: at });
  insert('agendas', { id: AGENDA, name: 'Consulta', slug: AGENDA, created_at: at, owner_user_id: OWNER });
  insert('agendas', { id: OTHER_AGENDA, name: 'Consulta', slug: OTHER_AGENDA, created_at: at, owner_user_id: OTHER_OWNER });
  insert('recurrences', { id: SHARED_RECURRENCE, frequency: 'semanal' });

  insert('patients', { id: BRUNO, full_name: 'Bruno Demo', created_at: at, owner_user_id: OWNER });
  insert('patients', { id: CARLA, full_name: 'Carla Demo', created_at: at, owner_user_id: OTHER_OWNER });
  insert('patients', { id: DARIO, full_name: 'Darío Demo', created_at: at, owner_user_id: OWNER, organization_id: ORG });

  const brunoBooking = randomUUID();
  insert('bookings', { id: brunoBooking, agenda_id: AGENDA, patient_id: BRUNO, start_at: '2026-12-03T15:00:00.000Z', end_at: '2026-12-03T16:00:00.000Z', recurrence_id: SHARED_RECURRENCE, created_at: at, owner_user_id: OWNER });
  insert('session_notes', { id: randomUUID(), patient_id: BRUNO, booking_id: brunoBooking, title: 'Sesión de Bruno', created_at: at, updated_at: at, owner_user_id: OWNER });
  insert('patient_files', { id: randomUUID(), patient_id: BRUNO, filename: 'bruno.pdf', stored_path: `${BRUNO}/bruno.pdf`, uploaded_at: at, owner_user_id: OWNER });
  insert('invoices', { id: randomUUID(), booking_id: brunoBooking, patient_id: BRUNO, owner_user_id: OWNER, folio: 'EI-2026-0002', amount: 80, sent_at: at });
  insert('notifications', { id: randomUUID(), recipient_user_id: OWNER, title: 'Llamar a Bruno', patient_id: BRUNO, created_at: at });
  insert('relational_cases', { id: SHARED_CASE, owner_user_id: OWNER, title: 'Pareja Demo', created_at: at, updated_at: at });
  insert('case_members', { id: randomUUID(), case_id: SHARED_CASE, patient_id: BRUNO, owner_user_id: OWNER, created_at: at });
  insert('case_session_notes', { id: BRUNO_JOINT_NOTE, case_id: SHARED_CASE, owner_user_id: OWNER, title: 'Sesión conjunta', created_at: at, updated_at: at });
  insert('case_session_notes', { id: randomUUID(), case_id: SHARED_CASE, owner_user_id: OWNER, patient_id: BRUNO, title: 'Individual de Bruno', created_at: at, updated_at: at });

  const carlaBooking = randomUUID();
  insert('bookings', { id: carlaBooking, agenda_id: OTHER_AGENDA, patient_id: CARLA, start_at: FUTURE, end_at: FUTURE, created_at: at, owner_user_id: OTHER_OWNER });
  insert('session_notes', { id: randomUUID(), patient_id: CARLA, title: 'Sesión de Carla', created_at: at, updated_at: at, owner_user_id: OTHER_OWNER });

  brunoFile = writeUpload(`${BRUNO}/bruno.pdf`);
}

beforeAll(async () => {
  process.env.DATABASE_PATH = dbPath;
  process.env.UPLOADS_PATH = uploadsPath;
  process.env.CIE11_DATASET_PATH = path.join(tempDir, 'no-existe.json');
  delete process.env.SUPABASE_STORAGE_URL;
  delete (globalThis as { __escuchainternaDb?: unknown }).__escuchainternaDb;

  ({ getDb } = await import('@/shared/infrastructure/persistence/SqliteConnection'));
  ({ encryptField } = await import('@/shared/infrastructure/crypto/FieldEncryption'));
  ({ SqlitePatientRepository } = await import('@/contexts/patients/infrastructure/persistence/SqlitePatientRepository'));
  ({ SqlitePatientTrash } = await import('@/contexts/patients/infrastructure/persistence/SqlitePatientTrash'));
  tablesModule = await import('@/contexts/patients/infrastructure/persistence/patientDataTables');
  ({ StoragePatientAttachmentDisposal } = await import('@/contexts/patients/infrastructure/files/StoragePatientAttachmentDisposal'));
  ({ SqliteConsentInboxRepository } = await import('@/contexts/clinical-records/infrastructure/persistence/SqliteConsentInboxRepository'));
  ({ DeletePatient } = await import('@/contexts/patients/application/delete-patient/DeletePatient'));
  ({ DeletePatientMessage } = await import('@/contexts/patients/application/delete-patient/DeletePatientMessage'));
  ({ GetPatientDeletionSummary } = await import('@/contexts/patients/application/get-patient-deletion-summary/GetPatientDeletionSummary'));
  ({ RecoverDeletedPatient } = await import('@/contexts/patients/application/recover-deleted-patient/RecoverDeletedPatient'));
  ({ PurgeDeletedPatient } = await import('@/contexts/patients/application/purge-deleted-patient/PurgeDeletedPatient'));
  ({ PurgeDeletedPatientMessage } = await import('@/contexts/patients/application/purge-deleted-patient/PurgeDeletedPatientMessage'));
  ({ ListDeletedPatients } = await import('@/contexts/patients/application/list-deleted-patients/ListDeletedPatients'));

  seedEveryoneElse();
  seedAna();
});

afterAll(() => {
  try {
    getDb().close();
  } catch {
    /* ya cerrada */
  }
  delete (globalThis as { __escuchainternaDb?: unknown }).__escuchainternaDb;
  fs.rmSync(tempDir, { recursive: true, force: true });
});

describe('Tablas con datos de un paciente', () => {
  it('toda tabla del esquema que apunta a un paciente está en la papelera o exenta a propósito', () => {
    const known = new Set([
      ...tablesModule.PATIENT_DATA_TABLES.map((item) => item.table),
      ...tablesModule.TABLES_KEPT_AFTER_PATIENT_DELETION,
    ]);
    const pointing: string[] = [];
    for (const table of tableNames()) {
      const columns = getDb().prepare(`PRAGMA table_info('${table}')`).all() as Array<{ name: string }>;
      const references = getDb().prepare(`PRAGMA foreign_key_list('${table}')`).all() as Array<{ table: string }>;
      if (columns.some((column) => /patient_id/i.test(column.name)) || references.some((fk) => fk.table === 'patients')) {
        pointing.push(table);
      }
    }
    expect(pointing.length).toBeGreaterThan(15);
    expect(pointing.filter((table) => !known.has(table))).toEqual([]);
  });

  it('ninguna tabla fuera de la papelera depende de una fila que la papelera borra', () => {
    const handled = new Set(tablesModule.PATIENT_DATA_TABLES.map((item) => item.table));
    const outsiders: string[] = [];
    for (const table of tableNames()) {
      if (handled.has(table)) continue;
      for (const fk of getDb().prepare(`PRAGMA foreign_key_list('${table}')`).all() as Array<{ table: string; from: string }>) {
        if (handled.has(fk.table)) outsiders.push(`${table}.${fk.from} → ${fk.table}`);
      }
    }
    expect(outsiders).toEqual([]);
  });

  it('cada condición lleva solo parámetros del paciente', () => {
    for (const spec of tablesModule.PATIENT_DATA_TABLES) {
      const params = tablesModule.patientParams(spec.where, ANA);
      expect(() => getDb().prepare(`SELECT ${spec.key} FROM ${spec.table} WHERE ${spec.where}`).all(...params)).not.toThrow();
    }
  });
});

describe('Eliminar un paciente', () => {
  it('antes de eliminar, dice exactamente qué se va a borrar', async () => {
    const summary = await useCases().summary.get(ANA, NOW);
    expect(summary.fullName).toBe(ANA_NAME);
    expect(summary.retentionDays).toBe(30);
    expect(summary.contents).toEqual({
      appointments: 3,
      upcomingAppointments: 1,
      paidAppointments: 1,
      sessionNotes: 4,
      clinicalRecords: 1,
      diagnoses: 1,
      assessments: 1,
      privateNotes: 1,
      files: 1,
      reports: 1,
      consents: 3,
      familyMaps: 1,
      relationalCases: 2,
      receipts: 1,
      messages: 2,
      reminders: 2,
      assistantConversations: 1,
    });
  });

  it('no elimina si el nombre escrito no es el del paciente', async () => {
    const before = dump();
    await expect(useCases().remove.delete(new DeletePatientMessage(ANA, 'Ana María', NOW))).rejects.toThrow(
      /no coincide/,
    );
    await expect(useCases().remove.delete(new DeletePatientMessage(ANA, '   ', NOW))).rejects.toThrow(/no coincide/);
    expect(dump()).toEqual(before);
  });

  it('no elimina pacientes de otra cuenta ni de una organización', async () => {
    const before = dump();
    // Carla es de otra cuenta: para este titular no existe.
    await expect(useCases().remove.delete(new DeletePatientMessage(CARLA, 'Carla Demo', NOW))).rejects.toThrow(
      /No se encontró al paciente/,
    );
    await expect(useCases().summary.get(CARLA, NOW)).rejects.toThrow();
    // Y la otra cuenta tampoco puede con Ana.
    await expect(
      useCases(OTHER_OWNER).remove.delete(new DeletePatientMessage(ANA, ANA_NAME, NOW)),
    ).rejects.toThrow();
    await expect(new SqlitePatientTrash(OTHER_OWNER, OTHER_OWNER).contentsOf(ANA, NOW)).rejects.toThrow();
    // Darío pertenece a una organización.
    await expect(useCases().remove.delete(new DeletePatientMessage(DARIO, 'Darío Demo', NOW))).rejects.toThrow(
      /organización/,
    );
    await expect(useCases().summary.get(DARIO, NOW)).rejects.toThrow(/organización/);
    expect(dump()).toEqual(before);
  });

  it('se lleva todo lo del paciente y nada de nadie más, y se puede recuperar tal cual', async () => {
    const before = dump();

    // El nombre se acepta sin distinguir mayúsculas, acentos ni espacios de más.
    const deleted = await useCases().remove.delete(new DeletePatientMessage(ANA, '  ana  maria IBAÑEZ demo ', NOW));
    expect(deleted.daysLeft(NOW)).toBe(30);

    const after = dump();
    for (const table of tableNames()) {
      const kept = new Set(after.get(table));
      const removed = (before.get(table) ?? []).filter((row) => !kept.has(row));
      const previous = new Set(before.get(table));
      const added = (after.get(table) ?? []).filter((row) => !previous.has(row));

      const expectedKeys = [...(anaKeys.get(table) ?? [])].sort();
      const keyColumn = table === 'consent_reception_codes' ? 'code' : 'id';
      expect({ table, removed: removed.map((row) => String((JSON.parse(row) as Row)[keyColumn])).sort() }).toEqual({
        table,
        removed: expectedKeys,
      });
      const expectedAdded =
        table === 'deleted_patients' ? 1 : table === 'forgotten_consent_documents' ? 2 : table === 'record_access_log' ? 1 : 0;
      expect({ table, added: added.length }).toEqual({ table, added: expectedAdded });
    }
    expect(foreignKeyViolations()).toEqual([]);

    // Fuera de la consulta, pero sus archivos esperan en disco mientras dure la papelera.
    expect(await useCases().patients.findById(ANA)).toBeNull();
    expect(fs.existsSync(path.join(anaFolder, 'informe.pdf'))).toBe(true);
    expect(fs.existsSync(anaReceivedFile)).toBe(true);
    // El caso compartido sigue con Bruno y su sesión conjunta.
    expect(count('SELECT COUNT(*) AS n FROM case_members WHERE case_id = ?', SHARED_CASE)).toBe(1);
    expect(count('SELECT COUNT(*) AS n FROM case_session_notes WHERE id = ?', BRUNO_JOINT_NOTE)).toBe(1);
    expect(count('SELECT COUNT(*) AS n FROM recurrences WHERE id = ?', SHARED_RECURRENCE)).toBe(1);
    // La foto va cifrada: el nombre de la paciente no aparece en claro dentro de ella.
    const stored = getDb().prepare('SELECT snapshot, full_name FROM deleted_patients WHERE id = ?').get(ANA) as {
      snapshot: string;
      full_name: string;
    };
    expect(stored.snapshot.startsWith('enc:v1:')).toBe(true);
    // El nombre completo lleva espacios, que el base64 no usa: «Ana» sola puede salir por azar en el cifrado.
    expect(stored.snapshot).not.toContain(ANA_NAME);
    // La bitácora deja constancia y conserva lo anterior.
    expect(count("SELECT COUNT(*) AS n FROM record_access_log WHERE patient_id = ? AND action = 'paciente_a_papelera'", ANA)).toBe(1);
    expect(count("SELECT COUNT(*) AS n FROM record_access_log WHERE patient_id = ? AND action = 'ver'", ANA)).toBe(1);
    // La carpeta de recepción no vuelve a traer sus documentos.
    expect(await new SqliteConsentInboxRepository(OWNER).hasContent(HASH_ARCHIVED)).toBe(true);
    expect(await new SqliteConsentInboxRepository(OWNER).hasContent(HASH_PENDING)).toBe(true);
    expect(await new SqliteConsentInboxRepository(OTHER_OWNER).hasContent(HASH_ARCHIVED)).toBe(false);

    const listed = await useCases().list.list(NOW);
    expect(listed.map((item) => [item.patientId, item.fullName, item.daysLeft, item.contents.appointments])).toEqual([
      [ANA, ANA_NAME, 30, 3],
    ]);
    // Otra cuenta no ve ni puede tocar esta papelera.
    expect(await useCases(OTHER_OWNER).list.list(NOW)).toEqual([]);
    await expect(useCases(OTHER_OWNER).recover.recover(ANA, NOW)).rejects.toThrow(/papelera/);
    await expect(
      useCases(OTHER_OWNER).purge.purge(new PurgeDeletedPatientMessage(ANA, ANA_NAME, NOW)),
    ).rejects.toThrow(/papelera/);

    // Recuperar: todo vuelve exactamente como estaba (salvo la bitácora, que suma).
    const outcome = await useCases().recover.recover(ANA, NOW);
    expect(outcome).toEqual({ appointmentsCancelled: 0, receiptsRenumbered: 0, relationalCasesGone: 0 });
    const restored = dump();
    for (const table of tableNames()) {
      if (table === 'record_access_log') continue;
      expect({ table, rows: restored.get(table) }).toEqual({ table, rows: before.get(table) });
    }
    expect(foreignKeyViolations()).toEqual([]);
    expect(count("SELECT COUNT(*) AS n FROM record_access_log WHERE patient_id = ? AND action = 'paciente_recuperado'", ANA)).toBe(1);
    expect((await useCases().patients.findById(ANA))?.toPrimitives().fullName).toBe(ANA_NAME);
    await expect(useCases().recover.recover(ANA, NOW)).rejects.toThrow(/papelera/);
  });

  it('al recuperar se ajusta a lo que cambió mientras estaba en la papelera', async () => {
    const at = PAST;
    const elena = randomUUID();
    const mate = randomUUID();
    const template = randomUUID();
    const booking = randomUUID();
    const record = randomUUID();
    const invoice = randomUUID();
    const pendingMessage = randomUUID();
    const share = randomUUID();
    const sharedCase = randomUUID();
    const slot = '2026-12-15T15:00:00.000Z';

    insert('clinical_record_templates', { id: template, name: 'Plantilla que se borrará', sections_json: '[]', created_at: at, owner_user_id: OWNER });
    insert('patients', { id: elena, full_name: 'Elena Demo', created_at: at, owner_user_id: OWNER });
    insert('patients', { id: mate, full_name: 'Mateo Demo', created_at: at, owner_user_id: OWNER });
    insert('bookings', { id: booking, agenda_id: AGENDA, patient_id: elena, start_at: slot, end_at: slot, created_at: at, owner_user_id: OWNER });
    insert('clinical_records', { id: record, patient_id: elena, template_id: template, title: 'Historia', created_at: at, updated_at: at, owner_user_id: OWNER });
    insert('invoices', { id: invoice, booking_id: booking, patient_id: elena, owner_user_id: OWNER, folio: 'EI-2026-0007', amount: 50, sent_at: at });
    insert('outbox_messages', { id: pendingMessage, channel: 'email', recipient: 'elena.demo@example.test', template: 'recordatorio_sesion', body: 'Recordatorio', status: 'pendiente', booking_id: booking, patient_id: elena, created_at: at, owner_user_id: OWNER, next_attempt_at: slot });
    insert('patient_shares', { id: share, patient_id: elena, owner_user_id: OWNER, grantee_user_id: OTHER_OWNER, organization_id: ORG, created_by: OWNER, created_at: at });
    insert('relational_cases', { id: sharedCase, owner_user_id: OWNER, title: 'Pareja que se disolverá', created_at: at, updated_at: at });
    insert('case_members', { id: randomUUID(), case_id: sharedCase, patient_id: elena, owner_user_id: OWNER, created_at: at });
    insert('case_members', { id: randomUUID(), case_id: sharedCase, patient_id: mate, owner_user_id: OWNER, created_at: at });

    await useCases().remove.delete(new DeletePatientMessage(elena, 'Elena Demo', NOW));

    // Mientras tanto: el horario se da a otra persona, el folio se reutiliza, se borra la
    // plantilla y el caso de pareja desaparece.
    const otherBooking = randomUUID();
    insert('bookings', { id: otherBooking, agenda_id: AGENDA, patient_id: mate, start_at: slot, end_at: slot, created_at: at, owner_user_id: OWNER });
    insert('invoices', { id: randomUUID(), booking_id: otherBooking, patient_id: mate, owner_user_id: OWNER, folio: 'EI-2026-0007', amount: 60, sent_at: at });
    getDb().prepare('DELETE FROM clinical_record_templates WHERE id = ?').run(template);
    getDb().prepare('DELETE FROM case_members WHERE case_id = ?').run(sharedCase);
    getDb().prepare('DELETE FROM relational_cases WHERE id = ?').run(sharedCase);

    const outcome = await useCases().recover.recover(elena, NOW);
    expect(outcome).toEqual({ appointmentsCancelled: 1, receiptsRenumbered: 1, relationalCasesGone: 1 });
    expect(foreignKeyViolations()).toEqual([]);

    const one = (sql: string, id: string) => getDb().prepare(sql).get(id) as Row;
    expect(one('SELECT status FROM bookings WHERE id = ?', booking).status).toBe('cancelada');
    expect(one('SELECT status FROM bookings WHERE id = ?', otherBooking).status).toBe('agendada');
    expect(one('SELECT folio FROM invoices WHERE id = ?', invoice).folio).toBe('EI-2026-0008');
    expect(one('SELECT template_id FROM clinical_records WHERE id = ?', record).template_id).toBeNull();
    expect(one('SELECT status, next_attempt_at FROM outbox_messages WHERE id = ?', pendingMessage)).toEqual({
      status: 'omitido',
      next_attempt_at: null,
    });
    expect(one('SELECT revoked_at FROM patient_shares WHERE id = ?', share).revoked_at).toBe(NOW.toISOString());
    expect(count('SELECT COUNT(*) AS n FROM case_members WHERE patient_id = ?', elena)).toBe(0);
  });

  it('un documento recibido con su código pero archivado en otro paciente es de ese otro', async () => {
    const at = PAST;
    const fabio = randomUUID();
    const receipt = randomUUID();
    const consent = randomUUID();
    const hash = 'c'.repeat(64);
    const storedPath = `consentimientos/${OWNER}/${receipt}/documento.pdf`;
    insert('patients', { id: fabio, full_name: 'Fabio Demo', created_at: at, owner_user_id: OWNER });
    insert('patient_consents', { id: consent, patient_id: BRUNO, owner_user_id: OWNER, token: randomUUID(), template_title: 'Recibido', template_body: 'Texto', file_path: storedPath, created_at: at });
    insert('received_consents', { id: receipt, owner_user_id: OWNER, content_hash: hash, document_json: consentDocument(hash, storedPath), received_at: at, status: 'archivado', suggested_patient_id: fabio, patient_id: BRUNO, consent_id: consent });
    const file = writeUpload(storedPath);

    await useCases().remove.delete(new DeletePatientMessage(fabio, 'Fabio Demo', NOW));
    await useCases().purge.purge(new PurgeDeletedPatientMessage(fabio, 'fabio demo', NOW));

    const row = getDb().prepare('SELECT patient_id, consent_id, suggested_patient_id FROM received_consents WHERE id = ?').get(receipt) as Row;
    expect(row).toEqual({ patient_id: BRUNO, consent_id: consent, suggested_patient_id: null });
    expect(fs.existsSync(file)).toBe(true);
    expect(foreignKeyViolations()).toEqual([]);
  });

  it('el borrado definitivo exige el nombre y no deja filas ni archivos', async () => {
    await useCases().remove.delete(new DeletePatientMessage(ANA, ANA_NAME, NOW));

    await expect(useCases().purge.purge(new PurgeDeletedPatientMessage(ANA, 'Otra Persona', NOW))).rejects.toThrow(
      /no coincide/,
    );
    expect(count('SELECT COUNT(*) AS n FROM deleted_patients WHERE id = ?', ANA)).toBe(1);
    expect(fs.existsSync(anaFolder)).toBe(true);

    const result = await useCases().purge.purge(new PurgeDeletedPatientMessage(ANA, ANA_NAME, NOW));
    expect(result).toEqual({ filesLeft: 0 });

    // Ni en la papelera ni en ninguna tabla viva queda nada suyo…
    expect(count('SELECT COUNT(*) AS n FROM deleted_patients WHERE id = ?', ANA)).toBe(0);
    for (const spec of tablesModule.PATIENT_DATA_TABLES) {
      if (spec.table === 'recurrences' || spec.table === 'relational_cases') continue;
      const rows = getDb()
        .prepare(`SELECT ${spec.key} FROM ${spec.table} WHERE ${spec.where}`)
        .all(...tablesModule.patientParams(spec.where, ANA));
      expect({ table: spec.table, rows }).toEqual({ table: spec.table, rows: [] });
    }
    for (const [table, keys] of anaKeys) {
      const keyColumn = table === 'consent_reception_codes' ? 'code' : 'id';
      for (const key of keys) {
        expect({ table, left: count(`SELECT COUNT(*) AS n FROM ${table} WHERE ${keyColumn} = ?`, key) }).toEqual({ table, left: 0 });
      }
    }
    expect(foreignKeyViolations()).toEqual([]);
    // …ni en disco: su carpeta entera y los documentos recibidos, con sus carpetas.
    expect(fs.existsSync(anaFolder)).toBe(false);
    expect(fs.existsSync(path.dirname(anaReceivedFile))).toBe(false);
    expect(fs.existsSync(path.join(uploadsPath, 'consentimientos', OWNER, RECEIPT_PENDING))).toBe(false);
    // Lo de los demás sigue en su sitio.
    expect(fs.existsSync(brunoFile)).toBe(true);
    expect(count('SELECT COUNT(*) AS n FROM bookings WHERE patient_id = ?', BRUNO)).toBe(1);
    expect(count('SELECT COUNT(*) AS n FROM session_notes WHERE patient_id = ?', CARLA)).toBe(1);
    // Queda la bitácora, y la huella que impide reimportar sus documentos.
    expect(count("SELECT COUNT(*) AS n FROM record_access_log WHERE patient_id = ? AND action = 'paciente_eliminado'", ANA)).toBe(1);
    expect(await new SqliteConsentInboxRepository(OWNER).hasContent(HASH_ARCHIVED)).toBe(true);
    await expect(useCases().recover.recover(ANA, NOW)).rejects.toThrow(/papelera/);
  });

  it('al vencer el plazo se borra solo lo vencido', async () => {
    const at = PAST;
    const viejo = randomUUID();
    const reciente = randomUUID();
    insert('patients', { id: viejo, full_name: 'Gael Demo', created_at: at, owner_user_id: OWNER });
    insert('patients', { id: reciente, full_name: 'Hilda Demo', created_at: at, owner_user_id: OWNER });
    insert('patient_files', { id: randomUUID(), patient_id: viejo, filename: 'gael.pdf', stored_path: `${viejo}/gael.pdf`, uploaded_at: at, owner_user_id: OWNER });
    const oldFile = writeUpload(`${viejo}/gael.pdf`);

    const longAgo = new Date(NOW.getTime() - 31 * 86_400_000);
    await useCases().remove.delete(new DeletePatientMessage(viejo, 'Gael Demo', longAgo));
    await useCases().remove.delete(new DeletePatientMessage(reciente, 'Hilda Demo', NOW));

    expect(await useCases().purge.purgeExpired(NOW)).toBe(1);
    expect((await useCases().list.list(NOW)).map((item) => item.fullName)).toEqual(['Hilda Demo']);
    expect(fs.existsSync(oldFile)).toBe(false);
    expect(count("SELECT COUNT(*) AS n FROM record_access_log WHERE patient_id = ? AND action = 'paciente_eliminado_por_plazo'", viejo)).toBe(1);
    expect(await useCases().purge.purgeExpired(NOW)).toBe(0);
  });
});
