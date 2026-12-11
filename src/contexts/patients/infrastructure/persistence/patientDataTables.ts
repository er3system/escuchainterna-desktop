/**
 * TODO lo que cuelga de un paciente, tabla por tabla: la fuente única que usa la papelera
 * para sacar de la consulta a un paciente y para devolverlo.
 *
 * El ORDEN es el de inserción (primero los padres). Al eliminar se recorre al revés, así
 * ninguna clave foránea queda apuntando a algo que ya no está.
 *
 * `where` selecciona las filas del paciente; cada `?` recibe su id. Se evalúa ANTES de
 * borrar nada (primero se fotografía todo), y después cada fila se borra por su clave.
 *
 * Una tabla nueva con datos del paciente debe añadirse aquí: la prueba
 * `tests/unit/patients/PatientTrash.spec.ts` falla si el esquema tiene una tabla con
 * columna de paciente que no esté en esta lista ni entre las exentas.
 */
export interface PatientDataTable {
  table: string;
  /** Columna de la clave primaria. */
  key: string;
  where: string;
}

const NOTES_OF_PATIENT = 'SELECT id FROM session_notes WHERE patient_id = ?';
const BOOKINGS_OF_PATIENT = 'SELECT id FROM bookings WHERE patient_id = ?';
/** Casos de pareja o familia que se quedan sin integrantes al irse este paciente. */
const CASES_LEFT_EMPTY = `SELECT case_id FROM case_members WHERE patient_id = ?
   AND case_id NOT IN (SELECT case_id FROM case_members WHERE patient_id <> ?)`;

export const PATIENT_DATA_TABLES: readonly PatientDataTable[] = [
  { table: 'patients', key: 'id', where: 'id = ?' },
  {
    // Series de citas que solo usa este paciente (una serie compartida se queda).
    table: 'recurrences',
    key: 'id',
    where: `id IN (SELECT recurrence_id FROM bookings WHERE patient_id = ? AND recurrence_id IS NOT NULL)
      AND id NOT IN (SELECT recurrence_id FROM bookings WHERE patient_id <> ? AND recurrence_id IS NOT NULL)`,
  },
  { table: 'bookings', key: 'id', where: 'patient_id = ?' },
  { table: 'session_notes', key: 'id', where: 'patient_id = ?' },
  { table: 'ai_interactions', key: 'id', where: `session_note_id IN (${NOTES_OF_PATIENT})` },
  { table: 'supervision_session_reviews', key: 'id', where: `session_note_id IN (${NOTES_OF_PATIENT})` },
  { table: 'clinical_records', key: 'id', where: 'patient_id = ?' },
  {
    table: 'clinical_record_suggestions',
    key: 'id',
    where: 'record_id IN (SELECT id FROM clinical_records WHERE patient_id = ?)',
  },
  { table: 'diagnoses', key: 'id', where: 'patient_id = ?' },
  { table: 'patient_files', key: 'id', where: 'patient_id = ?' },
  { table: 'patient_notes', key: 'id', where: 'patient_id = ?' },
  { table: 'patient_assessments', key: 'id', where: 'patient_id = ?' },
  { table: 'family_maps', key: 'id', where: 'patient_id = ?' },
  { table: 'patient_reports', key: 'id', where: 'patient_id = ?' },
  { table: 'report_signature_requests', key: 'id', where: 'patient_id = ?' },
  { table: 'patient_consents', key: 'id', where: 'patient_id = ?' },
  { table: 'consent_reception_codes', key: 'code', where: 'patient_id = ?' },
  // Documentos recibidos ya archivados en su expediente, o llegados con su código y aún sin
  // revisar. Uno que llegó con su código pero se archivó en OTRO paciente es de ese otro.
  {
    table: 'received_consents',
    key: 'id',
    where: 'patient_id = ? OR (suggested_patient_id = ? AND patient_id IS NULL)',
  },
  { table: 'outbox_messages', key: 'id', where: `patient_id = ? OR booking_id IN (${BOOKINGS_OF_PATIENT})` },
  { table: 'invoices', key: 'id', where: `patient_id = ? OR booking_id IN (${BOOKINGS_OF_PATIENT})` },
  { table: 'ai_chat_threads', key: 'id', where: 'patient_id = ?' },
  {
    table: 'ai_chat_messages',
    key: 'id',
    where: 'thread_id IN (SELECT id FROM ai_chat_threads WHERE patient_id = ?)',
  },
  { table: 'relational_cases', key: 'id', where: `id IN (${CASES_LEFT_EMPTY})` },
  { table: 'case_members', key: 'id', where: 'patient_id = ?' },
  {
    // Sus notas individuales dentro de un caso y, si el caso se queda vacío, todas las del caso.
    // Las sesiones conjuntas de un caso que sigue con otros integrantes no se tocan.
    table: 'case_session_notes',
    key: 'id',
    where: `patient_id = ?
      OR member_id IN (SELECT id FROM case_members WHERE patient_id = ?)
      OR case_id IN (${CASES_LEFT_EMPTY})`,
  },
  { table: 'patient_shares', key: 'id', where: 'patient_id = ?' },
  { table: 'patient_assignments', key: 'id', where: 'patient_id = ?' },
  { table: 'notifications', key: 'id', where: `patient_id = ? OR link LIKE '/pacientes/' || ? || '%'` },
];

/**
 * Tablas con columna de paciente que la papelera NO toca, y por qué:
 * - `record_access_log`: la bitácora es el rastro de auditoría; nunca se borra.
 * - `deleted_patients`: la propia papelera.
 * - `forgotten_consent_documents`: huellas que evitan reimportar un documento ya eliminado.
 */
export const TABLES_KEPT_AFTER_PATIENT_DELETION: readonly string[] = [
  'record_access_log',
  'deleted_patients',
  'forgotten_consent_documents',
];

/** Parámetros para una condición de {@link PatientDataTable}: el id, una vez por cada `?`. */
export function patientParams(where: string, patientId: string): string[] {
  return Array.from({ length: where.split('?').length - 1 }, () => patientId);
}
