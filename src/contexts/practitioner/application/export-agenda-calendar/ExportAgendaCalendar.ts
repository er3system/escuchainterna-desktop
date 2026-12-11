import type { UUID } from '@haskou/value-objects';
import { renderAgendaCalendarFile } from '../../domain/AgendaCalendarFile';
import type { CalendarEventIdentity } from '../../domain/CalendarEventIdentity';
import type { CalendarSchedule } from '../../domain/CalendarSchedule';
import { CalendarTimeWindow } from '../../domain/value-objects/CalendarTimeWindow';

const DAY_MS = 86_400_000;
/** Lo que entra en el archivo: la última semana y los próximos 110 días. */
export const AGENDA_EXPORT_DAYS_BACK = 7;
export const AGENDA_EXPORT_DAYS_AHEAD = 110;

export interface AgendaCalendarExport {
  content: string;
  sessions: number;
}

/**
 * Archivo .ics de la agenda para importarlo en Google Calendar (u otro) sin
 * conectar ninguna cuenta. Solo horarios con el título genérico.
 */
export class ExportAgendaCalendar {
  public constructor(
    private readonly schedule: CalendarSchedule,
    private readonly identity: CalendarEventIdentity,
    private readonly now: () => number = Date.now,
  ) {}

  public async execute(owner: UUID): Promise<AgendaCalendarExport> {
    const now = this.now();
    const window = CalendarTimeWindow.create(
      new Date(now - AGENDA_EXPORT_DAYS_BACK * DAY_MS).toISOString(),
      new Date(now + AGENDA_EXPORT_DAYS_AHEAD * DAY_MS).toISOString(),
    );
    const slots = await this.schedule.slots(owner, window);
    const events = slots.map((slot) => {
      const time = slot.time.toPrimitives();
      return { id: this.identity.of(owner, slot.booking), start: Date.parse(time.start), end: Date.parse(time.end) };
    });
    return { content: renderAgendaCalendarFile(events, now), sessions: events.length };
  }
}
