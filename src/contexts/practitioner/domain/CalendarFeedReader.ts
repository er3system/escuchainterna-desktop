import type { CalendarFeedAddress } from './value-objects/CalendarFeedAddress';

/** Descarga el texto iCalendar de la dirección personal. */
export interface CalendarFeedReader {
  read(address: CalendarFeedAddress): Promise<string>;
}
