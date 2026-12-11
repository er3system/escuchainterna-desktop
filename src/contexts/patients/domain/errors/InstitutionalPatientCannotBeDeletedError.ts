import { DomainError } from '@/shared/domain/DomainError';

/** El expediente institucional pertenece a la organización: un tratante no puede borrarlo. */
export class InstitutionalPatientCannotBeDeletedError extends DomainError {
  public constructor() {
    super('Este paciente pertenece a una organización: no se puede eliminar, solo quitar de tu consulta.');
  }
}
