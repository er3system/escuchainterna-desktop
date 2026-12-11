import { DomainError } from '@/shared/domain/DomainError';

/** La cita desde la que se quiere tomar la nota no es de este paciente. */
export class SessionBookingNotFoundError extends DomainError {
  public constructor() {
    super('La cita indicada no pertenece a este paciente.');
  }
}
