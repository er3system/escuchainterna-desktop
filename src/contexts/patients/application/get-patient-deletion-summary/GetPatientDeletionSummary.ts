import { PATIENT_TRASH_RETENTION_DAYS } from '../../domain/DeletedPatient';
import { InstitutionalPatientCannotBeDeletedError } from '../../domain/errors/InstitutionalPatientCannotBeDeletedError';
import { PatientNotFoundError } from '../../domain/errors/PatientNotFoundError';
import type { PatientRepository } from '../../domain/repositories/PatientRepository';
import type { PatientTrash } from '../../domain/repositories/PatientTrash';
import type { PatientRecordContents } from '../../domain/value-objects/patientRecordContents';

/** Lo que la persona debe ver ANTES de eliminar: a quién y exactamente qué se lleva. */
export interface PatientDeletionSummary {
  patientId: string;
  fullName: string;
  archived: boolean;
  contents: PatientRecordContents;
  /** Días que quedará en la papelera antes de borrarse del todo. */
  retentionDays: number;
}

export class GetPatientDeletionSummary {
  public constructor(
    private readonly patients: PatientRepository,
    private readonly trash: PatientTrash,
  ) {}

  public async get(patientId: string, now: Date = new Date()): Promise<PatientDeletionSummary> {
    const patient = await this.patients.findById(patientId);
    if (!patient) throw new PatientNotFoundError(patientId);
    if (patient.owningOrganizationId()) throw new InstitutionalPatientCannotBeDeletedError();
    return {
      patientId,
      fullName: patient.toPrimitives().fullName,
      archived: patient.isArchived(),
      contents: await this.trash.contentsOf(patientId, now),
      retentionDays: PATIENT_TRASH_RETENTION_DAYS,
    };
  }
}
