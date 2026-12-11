import { DeletedPatient } from '../../domain/DeletedPatient';
import { InstitutionalPatientCannotBeDeletedError } from '../../domain/errors/InstitutionalPatientCannotBeDeletedError';
import { PatientNotFoundError } from '../../domain/errors/PatientNotFoundError';
import type { PatientRepository } from '../../domain/repositories/PatientRepository';
import type { PatientTrash } from '../../domain/repositories/PatientTrash';
import { PatientName } from '../../domain/value-objects/PatientName';
import type { DeletePatientMessage } from './DeletePatientMessage';

/**
 * Elimina un paciente de la consulta: él y todo lo suyo pasan a la papelera, de donde se
 * pueden recuperar hasta que venza el plazo. Solo pacientes propios (los de una
 * organización no se borran) y solo si quien lo pide escribió su nombre.
 */
export class DeletePatient {
  public constructor(
    private readonly patients: PatientRepository,
    private readonly trash: PatientTrash,
  ) {}

  public async delete(message: DeletePatientMessage): Promise<DeletedPatient> {
    const patient = await this.patients.findById(message.patientId);
    if (!patient) throw new PatientNotFoundError(message.patientId);
    if (patient.owningOrganizationId()) throw new InstitutionalPatientCannotBeDeletedError();
    message.confirmation.assertConfirms(new PatientName(patient.toPrimitives().fullName));

    return this.trash.discard(patient, message.requestedAt, DeletedPatient.purgeDateFor(message.requestedAt));
  }
}
