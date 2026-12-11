import { DomainError } from '@/shared/domain/DomainError';

export class InvalidWalkthroughOutcomeError extends DomainError {
  public constructor() {
    super('El recorrido de bienvenida solo puede quedar completado u omitido.');
  }
}
