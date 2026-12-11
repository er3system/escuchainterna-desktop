import { DeletedPatientNotFoundError } from '../../domain/errors/DeletedPatientNotFoundError';
import type { PatientRecoveryOutcome, PatientTrash } from '../../domain/repositories/PatientTrash';

/** Devuelve a la consulta a un paciente de la papelera, con todo lo que tenía. */
export class RecoverDeletedPatient {
  public constructor(private readonly trash: PatientTrash) {}

  public async recover(patientId: string, now: Date = new Date()): Promise<PatientRecoveryOutcome> {
    if (!(await this.trash.find(patientId))) throw new DeletedPatientNotFoundError();
    return this.trash.recover(patientId, now);
  }
}
