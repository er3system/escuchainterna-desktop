import { DomainError } from '@/shared/domain/DomainError';

export class DeletedPatientNotFoundError extends DomainError {
  public constructor() {
    super('Ese paciente ya no está en la papelera.');
  }
}
