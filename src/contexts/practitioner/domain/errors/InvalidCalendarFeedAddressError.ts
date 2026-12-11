import { DomainError } from '@/shared/domain/DomainError';

/** Solo se admite la dirección iCal de Google Calendar (https, sin redirecciones). */
export class InvalidCalendarFeedAddressError extends DomainError {
  public constructor() {
    super(
      'Pega la «dirección secreta en formato iCal» de tu calendario de Google. Empieza por https://calendar.google.com/calendar/ical/ y termina en basic.ics.',
    );
  }
}
