import { DomainError } from '@/shared/domain/DomainError';

export class PatientDeletionNotConfirmedError extends DomainError {
  public constructor() {
    super('El nombre escrito no coincide con el del paciente. No se eliminó nada.');
  }
}
