import type { DatabaseAdapter, SqlParam } from '@/shared/infrastructure/persistence/DatabaseAdapter';
import { getDatabaseAdapter } from '@/shared/infrastructure/persistence/SqliteAdapter';
import { decryptField, encryptField } from '@/shared/infrastructure/crypto/FieldEncryption';
import {
  logPatientLifecycle,
  type PatientLifecycleAction,
} from '@/shared/infrastructure/audit/recordAccessLog';
import { InvoiceFolio } from '@/contexts/billing/domain/value-objects/InvoiceFolio';
import { DeletedPatient } from '../../domain/DeletedPatient';
import type { Patient } from '../../domain/Patient';
import { DeletedPatientNotFoundError } from '../../domain/errors/DeletedPatientNotFoundError';
import { PatientNotFoundError } from '../../domain/errors/PatientNotFoundError';
import type {
  PatientPurgeReason,
  PatientRecoveryOutcome,
  PatientTrash,
} from '../../domain/repositories/PatientTrash';
import {
  EMPTY_PATIENT_RECORD_CONTENTS,
  type PatientRecordContents,
} from '../../domain/value-objects/patientRecordContents';
import { PATIENT_DATA_TABLES, patientParams } from './patientDataTables';

type StoredRow = Record<string, SqlParam>;

/** La foto de un paciente: sus filas tal como estaban, en orden de inserción. */
interface PatientSnapshot {
  version: 1;
  tables: Array<{ table: string; rows: StoredRow[] }>;
  /** Rutas de sus archivos adjuntos en el almacenamiento (se retiran al borrar del todo). */
  files: string[];
}

interface TrashRow {
  id: string;
  full_name: string;
  deleted_at: string;
  purge_after: string;
  summary_json: string;
}

/** SQLite admite miles de parámetros; con trozos pequeños el borrado sirve en cualquier motor. */
const DELETE_CHUNK = 200;

function chunked<T>(items: readonly T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let start = 0; start < items.length; start += size) chunks.push(items.slice(start, start + size));
  return chunks;
}

function keyColumnOf(table: string): string {
  const spec = PATIENT_DATA_TABLES.find((item) => item.table === table);
  if (!spec) throw new Error(`La papelera no conoce la tabla «${table}».`);
  return spec.key;
}

function toDeletedPatient(row: TrashRow): DeletedPatient {
  let contents: PatientRecordContents = EMPTY_PATIENT_RECORD_CONTENTS;
  try {
    contents = { ...EMPTY_PATIENT_RECORD_CONTENTS, ...(JSON.parse(row.summary_json) as Partial<PatientRecordContents>) };
  } catch {
    /* Un resumen ilegible no impide ver ni recuperar al paciente. */
  }
  return DeletedPatient.fromPrimitives({
    patientId: row.id,
    fullName: row.full_name,
    deletedAt: row.deleted_at,
    purgeAfter: row.purge_after,
    contents,
  });
}

/** Rutas de los archivos adjuntos que aparecen en la foto (sin repetir). */
function storedFilesOf(tables: PatientSnapshot['tables']): string[] {
  const paths = new Set<string>();
  const add = (value: unknown) => {
    if (typeof value === 'string' && value.trim() !== '') paths.add(value);
  };
  for (const { table, rows } of tables) {
    for (const row of rows) {
      if (table === 'patient_files') add(row.stored_path);
      if (table === 'patient_consents') add(row.file_path);
      if (table === 'received_consents' && typeof row.document_json === 'string') {
        try {
          add((JSON.parse(decryptField(row.document_json)) as { storedPath?: unknown }).storedPath);
        } catch {
          /* Documento ilegible: no hay ruta que retirar. */
        }
      }
    }
  }
  return [...paths];
}

/**
 * Papelera de pacientes sobre SQLite, acotada al dueño de la sesión. Cada operación abre
 * SU transacción (no llamarla desde dentro de otra): fotografía, mueve y deja la bitácora,
 * o no hace nada.
 */
export class SqlitePatientTrash implements PatientTrash {
  public constructor(
    private readonly ownerUserId: string,
    /** Quién hace la acción (queda en la bitácora). */
    private readonly actorUserId: string,
    private readonly db: DatabaseAdapter = getDatabaseAdapter(),
  ) {}

  public async contentsOf(patientId: string, now: Date): Promise<PatientRecordContents> {
    await this.assertOwned(patientId);
    return this.countContents(patientId, now);
  }

  public async discard(patient: Patient, deletedAt: Date, purgeAfter: Date): Promise<DeletedPatient> {
    const patientId = patient.patientId();
    return this.db.transaction(async () => {
      await this.assertOwned(patientId);
      const contents = await this.countContents(patientId, deletedAt);

      // 1. La foto: todo lo del paciente, antes de borrar nada.
      const tables: PatientSnapshot['tables'] = [];
      for (const spec of PATIENT_DATA_TABLES) {
        const rows = await this.db.query<StoredRow>(
          `SELECT * FROM ${spec.table} WHERE ${spec.where}`,
          patientParams(spec.where, patientId),
        );
        tables.push({ table: spec.table, rows });
      }
      const snapshot: PatientSnapshot = { version: 1, tables, files: storedFilesOf(tables) };

      // 2. A la papelera.
      const stored = {
        id: patientId,
        full_name: patient.toPrimitives().fullName,
        deleted_at: deletedAt.toISOString(),
        purge_after: purgeAfter.toISOString(),
        summary_json: JSON.stringify(contents),
      };
      await this.db.execute(
        `INSERT INTO deleted_patients
           (id, owner_user_id, full_name, deleted_at, purge_after, deleted_by, summary_json, snapshot)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          stored.id,
          this.ownerUserId,
          stored.full_name,
          stored.deleted_at,
          stored.purge_after,
          this.actorUserId,
          stored.summary_json,
          encryptField(JSON.stringify(snapshot)),
        ],
      );

      // 3. Que la carpeta de recepción no vuelva a traer sus documentos ya eliminados.
      for (const row of tables.find((item) => item.table === 'received_consents')?.rows ?? []) {
        if (typeof row.content_hash !== 'string') continue;
        await this.db.execute(
          `INSERT INTO forgotten_consent_documents (owner_user_id, content_hash, patient_id, forgotten_at)
           VALUES (?, ?, ?, ?)
           ON CONFLICT(owner_user_id, content_hash) DO NOTHING`,
          [this.ownerUserId, row.content_hash, patientId, stored.deleted_at],
        );
      }

      // 4. Fuera de la consulta: de los hijos al padre, exactamente las filas fotografiadas.
      for (const { table, rows } of [...tables].reverse()) {
        const key = keyColumnOf(table);
        const keys = rows.map((row) => row[key]).filter((value): value is string => typeof value === 'string');
        for (const chunk of chunked(keys, DELETE_CHUNK)) {
          await this.db.execute(
            `DELETE FROM ${table} WHERE ${key} IN (${chunk.map(() => '?').join(', ')})`,
            chunk,
          );
        }
      }

      await this.log(patientId, 'paciente_a_papelera', deletedAt);
      return toDeletedPatient(stored);
    });
  }

  public async list(): Promise<DeletedPatient[]> {
    const rows = await this.db.query<TrashRow>(
      `SELECT id, full_name, deleted_at, purge_after, summary_json
         FROM deleted_patients WHERE owner_user_id = ? ORDER BY deleted_at DESC`,
      [this.ownerUserId],
    );
    return rows.map(toDeletedPatient);
  }

  public async find(patientId: string): Promise<DeletedPatient | null> {
    const row = await this.db.queryRow<TrashRow>(
      `SELECT id, full_name, deleted_at, purge_after, summary_json
         FROM deleted_patients WHERE id = ? AND owner_user_id = ?`,
      [patientId, this.ownerUserId],
    );
    return row ? toDeletedPatient(row) : null;
  }

  public async recover(patientId: string, recoveredAt: Date): Promise<PatientRecoveryOutcome> {
    return this.db.transaction(async () => {
      const snapshot = await this.readSnapshot(patientId);
      if (!snapshot) throw new DeletedPatientNotFoundError();

      const outcome: PatientRecoveryOutcome = {
        appointmentsCancelled: 0,
        receiptsRenumbered: 0,
        relationalCasesGone: 0,
      };
      const casesGone = new Set<string>();

      for (const { table, rows } of snapshot.tables) {
        const key = keyColumnOf(table);
        for (const original of rows) {
          const row = await this.fitToCurrentState(table, { ...original }, recoveredAt, outcome, casesGone);
          if (!row) continue;
          // Una fila que ya está (no debería) no se pisa: lo que hay en la consulta manda.
          if (await this.db.queryRow(`SELECT 1 AS found FROM ${table} WHERE ${key} = ?`, [row[key] ?? null])) continue;
          const columns = Object.keys(row);
          await this.db.execute(
            `INSERT INTO ${table} (${columns.join(', ')}) VALUES (${columns.map(() => '?').join(', ')})`,
            columns.map((column) => row[column] ?? null),
          );
        }
      }
      outcome.relationalCasesGone = casesGone.size;

      await this.db.execute(
        'DELETE FROM forgotten_consent_documents WHERE owner_user_id = ? AND patient_id = ?',
        [this.ownerUserId, patientId],
      );
      await this.db.execute('DELETE FROM deleted_patients WHERE id = ? AND owner_user_id = ?', [
        patientId,
        this.ownerUserId,
      ]);
      await this.log(patientId, 'paciente_recuperado', recoveredAt);
      return outcome;
    });
  }

  public async purge(patientId: string, purgedAt: Date, reason: PatientPurgeReason): Promise<string[]> {
    return this.db.transaction(async () => {
      const row = await this.db.queryRow<{ snapshot: string }>(
        'SELECT snapshot FROM deleted_patients WHERE id = ? AND owner_user_id = ?',
        [patientId, this.ownerUserId],
      );
      if (!row) throw new DeletedPatientNotFoundError();
      // Una foto ilegible (p. ej. otra clave de cifrado) no impide borrar: sin ella no hay
      // lista de archivos, pero la carpeta del paciente se retira igual.
      let files: string[] = [];
      try {
        files = (JSON.parse(decryptField(row.snapshot)) as PatientSnapshot).files ?? [];
      } catch {
        files = [];
      }
      await this.db.execute('DELETE FROM deleted_patients WHERE id = ? AND owner_user_id = ?', [
        patientId,
        this.ownerUserId,
      ]);
      await this.log(
        patientId,
        reason === 'plazo' ? 'paciente_eliminado_por_plazo' : 'paciente_eliminado',
        purgedAt,
      );
      // Solo se retira del disco lo que ya nadie usa: una ruta que siga en un expediente
      // vivo (no debería ocurrir) se queda donde está.
      const unused: string[] = [];
      for (const storedPath of files) {
        const inUse =
          (await this.exists('patient_files', 'stored_path', storedPath)) ||
          (await this.exists('patient_consents', 'file_path', storedPath));
        if (!inUse) unused.push(storedPath);
      }
      return unused;
    });
  }

  // ---------------------------------------------------------------------------

  private async assertOwned(patientId: string): Promise<void> {
    const row = await this.db.queryRow('SELECT id FROM patients WHERE id = ? AND owner_user_id = ?', [
      patientId,
      this.ownerUserId,
    ]);
    if (!row) throw new PatientNotFoundError(patientId);
  }

  private async count(sql: string, params: SqlParam[]): Promise<number> {
    const row = await this.db.queryRow<{ n: number }>(sql, params);
    return Number(row?.n ?? 0);
  }

  private async countContents(patientId: string, now: Date): Promise<PatientRecordContents> {
    const one = [patientId];
    const two = [patientId, patientId];
    const byPatient = (table: string) => this.count(`SELECT COUNT(*) AS n FROM ${table} WHERE patient_id = ?`, one);
    const ofBookings = '(SELECT id FROM bookings WHERE patient_id = ?)';

    return {
      appointments: await byPatient('bookings'),
      upcomingAppointments: await this.count(
        `SELECT COUNT(*) AS n FROM bookings WHERE patient_id = ? AND status != 'cancelada' AND start_at >= ?`,
        [patientId, now.toISOString()],
      ),
      paidAppointments: await this.count(
        `SELECT COUNT(*) AS n FROM bookings WHERE patient_id = ? AND payment_status = 'pagada'`,
        one,
      ),
      sessionNotes:
        (await byPatient('session_notes')) +
        (await this.count(
          `SELECT COUNT(*) AS n FROM case_session_notes
            WHERE patient_id = ? OR member_id IN (SELECT id FROM case_members WHERE patient_id = ?)`,
          two,
        )),
      clinicalRecords: await byPatient('clinical_records'),
      diagnoses: await byPatient('diagnoses'),
      assessments: await byPatient('patient_assessments'),
      privateNotes: await byPatient('patient_notes'),
      files: await byPatient('patient_files'),
      reports: await byPatient('patient_reports'),
      consents:
        (await byPatient('patient_consents')) +
        // Documentos recibidos que aún no son un consentimiento de su expediente.
        (await this.count(
          `SELECT COUNT(*) AS n FROM received_consents
            WHERE (patient_id = ? OR (suggested_patient_id = ? AND patient_id IS NULL)) AND consent_id IS NULL`,
          two,
        )),
      familyMaps: await byPatient('family_maps'),
      relationalCases: await this.count(
        'SELECT COUNT(DISTINCT case_id) AS n FROM case_members WHERE patient_id = ?',
        one,
      ),
      receipts: await this.count(
        `SELECT COUNT(*) AS n FROM invoices WHERE patient_id = ? OR booking_id IN ${ofBookings}`,
        two,
      ),
      messages: await this.count(
        `SELECT COUNT(*) AS n FROM outbox_messages WHERE patient_id = ? OR booking_id IN ${ofBookings}`,
        two,
      ),
      reminders: await this.count(
        `SELECT COUNT(*) AS n FROM notifications WHERE patient_id = ? OR link LIKE '/pacientes/' || ? || '%'`,
        two,
      ),
      assistantConversations: await byPatient('ai_chat_threads'),
    };
  }

  private async readSnapshot(patientId: string): Promise<PatientSnapshot | null> {
    const row = await this.db.queryRow<{ snapshot: string }>(
      'SELECT snapshot FROM deleted_patients WHERE id = ? AND owner_user_id = ?',
      [patientId, this.ownerUserId],
    );
    if (!row) return null;
    try {
      const snapshot = JSON.parse(decryptField(row.snapshot)) as PatientSnapshot;
      if (!Array.isArray(snapshot.tables)) throw new Error('Foto sin tablas.');
      return snapshot;
    } catch {
      throw new Error(
        'No se pudo leer lo guardado en la papelera (¿cambió la clave de cifrado de la consulta?). No se modificó nada.',
      );
    }
  }

  private async exists(table: string, column: string, value: SqlParam | undefined): Promise<boolean> {
    if (value === null || value === undefined) return false;
    return Boolean(await this.db.queryRow(`SELECT 1 AS found FROM ${table} WHERE ${column} = ?`, [value]));
  }

  /**
   * Ajusta una fila de la foto a cómo está HOY la consulta, que pudo cambiar mientras el
   * paciente estaba en la papelera. Devuelve null si la fila ya no tiene dónde volver.
   */
  private async fitToCurrentState(
    table: string,
    row: StoredRow,
    recoveredAt: Date,
    outcome: PatientRecoveryOutcome,
    casesGone: Set<string>,
  ): Promise<StoredRow | null> {
    switch (table) {
      case 'bookings': {
        if (row.recurrence_id && !(await this.exists('recurrences', 'id', row.recurrence_id))) row.recurrence_id = null;
        // El horario pudo darse a otra persona: la cita vuelve, pero cancelada (el índice
        // idx_bookings_no_double no admite dos citas vivas en el mismo hueco).
        if (row.status !== 'cancelada') {
          const taken = await this.db.queryRow(
            `SELECT 1 AS found FROM bookings
              WHERE owner_user_id = ? AND agenda_id = ? AND start_at = ? AND status != 'cancelada'`,
            [row.owner_user_id ?? null, row.agenda_id ?? null, row.start_at ?? null],
          );
          if (taken) {
            row.status = 'cancelada';
            outcome.appointmentsCancelled += 1;
          }
        }
        return row;
      }
      case 'clinical_records':
        // La plantilla pudo borrarse; la historia conserva sus propias secciones y respuestas.
        if (row.template_id && !(await this.exists('clinical_record_templates', 'id', row.template_id))) {
          row.template_id = null;
        }
        return row;
      case 'case_members':
      case 'case_session_notes':
        if (!(await this.exists('relational_cases', 'id', row.case_id))) {
          if (typeof row.case_id === 'string') casesGone.add(row.case_id);
          return null;
        }
        return row;
      case 'patient_assignments':
        return (await this.exists('organizations', 'id', row.organization_id)) ? row : null;
      case 'received_consents': {
        const duplicated = await this.db.queryRow(
          'SELECT 1 AS found FROM received_consents WHERE owner_user_id = ? AND content_hash = ?',
          [row.owner_user_id ?? null, row.content_hash ?? null],
        );
        return duplicated ? null : row;
      }
      case 'outbox_messages':
        // Un recordatorio que seguía por enviarse ya no se manda al volver: sería de otra época.
        if (row.status === 'pendiente') {
          row.status = 'omitido';
          row.sent_at = null;
          row.next_attempt_at = null;
        }
        return row;
      case 'invoices': {
        const folioTaken = await this.db.queryRow(
          'SELECT 1 AS found FROM invoices WHERE owner_user_id = ? AND folio = ?',
          [row.owner_user_id ?? null, row.folio ?? null],
        );
        if (folioTaken) {
          row.folio = await this.nextFreeFolio(String(row.owner_user_id ?? ''), String(row.folio ?? ''), recoveredAt);
          outcome.receiptsRenumbered += 1;
        }
        return row;
      }
      case 'patient_shares':
        // Lo compartido con un colega no se reactiva solo: vuelve revocado.
        if (!row.revoked_at) row.revoked_at = recoveredAt.toISOString();
        return row;
      default:
        return row;
    }
  }

  /** Siguiente folio libre del año del recibo (misma regla que al emitir uno nuevo). */
  private async nextFreeFolio(ownerUserId: string, takenFolio: string, recoveredAt: Date): Promise<string> {
    const year = Number(/^EI-(\d{4})-/.exec(takenFolio)?.[1] ?? recoveredAt.getFullYear());
    const rows = await this.db.query<{ folio: string }>(
      'SELECT folio FROM invoices WHERE owner_user_id = ? AND folio LIKE ?',
      [ownerUserId, `EI-${year}-%`],
    );
    let max = 0;
    for (const { folio } of rows) {
      const sequence = Number(folio.split('-')[2]);
      if (Number.isFinite(sequence) && sequence > max) max = sequence;
    }
    return InvoiceFolio.generate(year, max + 1).valueOf();
  }

  private log(patientId: string, action: PatientLifecycleAction, at: Date): Promise<void> {
    return logPatientLifecycle(this.actorUserId, patientId, action, at, this.db);
  }
}
