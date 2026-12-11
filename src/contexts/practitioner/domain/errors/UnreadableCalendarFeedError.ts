import { DomainError } from '@/shared/domain/DomainError';

/** El texto recibido no es un calendario iCalendar utilizable (o es desmesurado). */
export class UnreadableCalendarFeedError extends DomainError {
  public constructor(
    message = 'Esa dirección no devolvió un calendario válido. Copia de nuevo la «dirección secreta en formato iCal» de Google Calendar.',
  ) {
    super(message);
  }
}
