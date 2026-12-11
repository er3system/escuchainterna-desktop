import { PatientDeletionConfirmation } from '../../domain/value-objects/PatientDeletionConfirmation';

export class PurgeDeletedPatientMessage {
  public readonly confirmation: PatientDeletionConfirmation;

  public constructor(
    public readonly patientId: string,
    /** El nombre del paciente, escrito por la persona para confirmar. */
    typedName: string,
    public readonly requestedAt: Date = new Date(),
  ) {
    this.confirmation = new PatientDeletionConfirmation(typedName);
  }
}
