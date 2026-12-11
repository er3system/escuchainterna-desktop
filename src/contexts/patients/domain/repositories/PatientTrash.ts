import type { DeletedPatient } from '../DeletedPatient';
import type { Patient } from '../Patient';
import type { PatientRecordContents } from '../value-objects/patientRecordContents';

/**
 * Lo que no pudo volver exactamente igual al recuperar un paciente; todo lo demás vuelve
 * tal como estaba. Módulo de solo tipos: lo pueden importar los client components.
 */
export interface PatientRecoveryOutcome {
  /** Citas que vuelven canceladas porque su horario ya lo ocupa otra cita. */
  appointmentsCancelled: number;
  /** Recibos que cambian de folio porque el suyo se usó mientras estaba en la papelera. */
  receiptsRenumbered: number;
  /** Casos de pareja o familia que ya no existen: su participación en ellos no vuelve. */
  relationalCasesGone: number;
}

export type PatientPurgeReason = 'manual' | 'plazo';

/**
 * Papelera de pacientes, acotada al dueño de la sesión. Cada operación es atómica: o se
 * mueve todo lo del paciente o no se mueve nada, y deja su rastro en la bitácora.
 */
export interface PatientTrash {
  /** Cuenta lo que cuelga de un paciente de la consulta. */
  contentsOf(patientId: string, now: Date): Promise<PatientRecordContents>;

  /** Saca de la consulta al paciente y todo lo suyo, y lo guarda en la papelera. */
  discard(patient: Patient, deletedAt: Date, purgeAfter: Date): Promise<DeletedPatient>;

  list(): Promise<DeletedPatient[]>;

  find(patientId: string): Promise<DeletedPatient | null>;

  /** Devuelve a la consulta al paciente y todo lo suyo. */
  recover(patientId: string, recoveredAt: Date): Promise<PatientRecoveryOutcome>;

  /**
   * Borra definitivamente lo guardado en la papelera. Devuelve las rutas de sus archivos
   * adjuntos, que quien llama retira del disco una vez confirmado el borrado.
   */
  purge(patientId: string, purgedAt: Date, reason: PatientPurgeReason): Promise<string[]>;
}
