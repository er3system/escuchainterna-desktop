import type { UUID } from '@haskou/value-objects';
import type { CalendarSyncJournal } from '../../domain/CalendarSyncJournal';
import type { CalendarSyncReport } from '../../domain/CalendarSyncReport';

const MAX_OWNERS = 200;

/**
 * Diario en memoria del proceso. A propósito NO persiste: las ocupaciones del
 * calendario personal desaparecen al cerrar el programa.
 */
export class InMemoryCalendarSyncJournal implements CalendarSyncJournal {
  private readonly reports = new Map<string, CalendarSyncReport>();

  public record(owner: UUID, report: CalendarSyncReport): void {
    const key = owner.toString();
    this.reports.delete(key);
    this.reports.set(key, report);
    if (this.reports.size > MAX_OWNERS) {
      const oldest = this.reports.keys().next().value;
      if (oldest !== undefined) this.reports.delete(oldest);
    }
  }

  public last(owner: UUID): CalendarSyncReport | null {
    return this.reports.get(owner.toString()) ?? null;
  }

  public forget(owner: UUID): void {
    this.reports.delete(owner.toString());
  }
}
