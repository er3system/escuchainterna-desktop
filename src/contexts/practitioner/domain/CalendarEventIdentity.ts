import type { UUID } from '@haskou/value-objects';

/** Identificador opaco y estable de una sesión para calendarios externos. */
export interface CalendarEventIdentity {
  of(owner: UUID, booking: UUID): string;
}
