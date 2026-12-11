import { createHash } from 'node:crypto';
import type { UUID } from '@haskou/value-objects';
import type { CalendarEventIdentity } from '../../domain/CalendarEventIdentity';

/**
 * Mismo identificador que usa la publicación en Google (`ei` + sha256 de
 * dueño:sesión): opaco, estable y sin revelar los ids locales.
 */
export class Sha256CalendarEventIdentity implements CalendarEventIdentity {
  public of(owner: UUID, booking: UUID): string {
    return `ei${createHash('sha256').update(`${owner.toString()}:${booking.toString()}`).digest('hex')}`;
  }
}
