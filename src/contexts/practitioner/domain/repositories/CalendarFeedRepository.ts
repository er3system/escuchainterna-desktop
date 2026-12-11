import type { UUID } from '@haskou/value-objects';
import type { CalendarFeedAddress } from '../value-objects/CalendarFeedAddress';

/** Dirección iCal personal de cada profesional (se guarda cifrada). */
export interface CalendarFeedRepository {
  find(owner: UUID): Promise<CalendarFeedAddress | null>;
  save(owner: UUID, address: CalendarFeedAddress): Promise<void>;
  remove(owner: UUID): Promise<void>;
}
