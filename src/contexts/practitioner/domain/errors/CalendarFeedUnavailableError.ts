import { DomainError } from '@/shared/domain/DomainError';

/** No se pudo descargar el calendario personal (sin red, dirección revocada…). */
export class CalendarFeedUnavailableError extends DomainError {
  public constructor(
    message = 'No se pudo leer tu calendario de Google. Comprueba internet; si restableciste la dirección secreta, pégala de nuevo.',
  ) {
    super(message);
  }
}
