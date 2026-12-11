import type { UUID } from '@haskou/value-objects';
import type { CalendarSyncReport } from './CalendarSyncReport';

/**
 * Último resultado de sincronización por dueño. Vive solo en memoria mientras
 * el programa está abierto: las ocupaciones personales nunca se escriben a disco.
 */
export interface CalendarSyncJournal {
  record(owner: UUID, report: CalendarSyncReport): void;
  last(owner: UUID): CalendarSyncReport | null;
  forget(owner: UUID): void;
}
