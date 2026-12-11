import { Timestamp } from '@haskou/value-objects';
import { DomainError } from '@/shared/domain/DomainError';
import { AGENDA_EVENT_UID_SUFFIX } from '../../domain/AgendaCalendarFile';
import type { CalendarFeedReader } from '../../domain/CalendarFeedReader';
import type { CalendarSchedule } from '../../domain/CalendarSchedule';
import type { CalendarSessionSlot } from '../../domain/CalendarSessionSlot';
import type { CalendarSyncJournal } from '../../domain/CalendarSyncJournal';
import type {
  CalendarBusyPeriod,
  CalendarConflict,
  CalendarSyncAttention,
  CalendarSyncReport,
  CalendarSyncSource,
} from '../../domain/CalendarSyncReport';
import type { GoogleCalendarGateway } from '../../domain/GoogleCalendarGateway';
import { readPersonalCalendarFeed, type BusyInterval } from '../../domain/PersonalCalendarFeed';
import { calendarScheduleFingerprint } from '../../domain/calendarScheduleFingerprint';
import { personalBusyBeyondSessions } from '../../domain/personalBusyBeyondSessions';
import { GoogleCalendarAccessError } from '../../domain/errors/GoogleCalendarAccessError';
import { GoogleCalendarReauthorizationRequiredError } from '../../domain/errors/GoogleCalendarReauthorizationRequiredError';
import type { CalendarFeedRepository } from '../../domain/repositories/CalendarFeedRepository';
import type { GoogleCalendarConnectionRepository } from '../../domain/repositories/GoogleCalendarConnectionRepository';
import { CalendarTimeWindow } from '../../domain/value-objects/CalendarTimeWindow';
import type { SyncPersonalCalendarMessage } from './SyncPersonalCalendarMessage';

const DAY_MS = 86_400_000;
/** Ventana que se mantiene al día: desde ayer hasta dos meses vista. */
export const CALENDAR_SYNC_DAYS_BACK = 1;
export const CALENDAR_SYNC_DAYS_AHEAD = 60;
/** Las pasadas periódicas no repiten trabajo si la anterior es más reciente que esto. */
const MINIMUM_INTERVAL_MS = 60_000;
const MAX_BUSY_PERIODS = 2000;

function intervalOf(window: CalendarTimeWindow): BusyInterval {
  const period = window.toPrimitives();
  return { start: Date.parse(period.start), end: Date.parse(period.end) };
}

function mergeBusy(intervals: BusyInterval[]): BusyInterval[] {
  const sorted = [...intervals].sort((a, b) => a.start - b.start);
  const merged: BusyInterval[] = [];
  for (const interval of sorted) {
    const last = merged[merged.length - 1];
    if (last && interval.start <= last.end) last.end = Math.max(last.end, interval.end);
    else merged.push({ ...interval });
  }
  return merged;
}

/**
 * Mantiene al día el calendario personal mientras el programa está abierto:
 *
 * 1. Si hay una cuenta de Google autorizada con publicación automática y la
 *    agenda cambió desde la última vez, publica los horarios (solo «Sesión de
 *    consulta», inicio y fin).
 * 2. Lee CUÁNDO está ocupada la persona (cuenta de Google y/o dirección iCal)
 *    y señala las sesiones futuras que se cruzan con esas ocupaciones.
 *
 * Sin red o sin permiso no falla: deja un informe que dice qué hace falta.
 */
export class SyncPersonalCalendar {
  public constructor(
    private readonly connections: GoogleCalendarConnectionRepository,
    private readonly google: GoogleCalendarGateway,
    private readonly schedule: CalendarSchedule,
    private readonly feeds: CalendarFeedRepository,
    private readonly feedReader: CalendarFeedReader,
    private readonly journal: CalendarSyncJournal,
    private readonly now: () => number = Date.now,
  ) {}

  public async execute(message: SyncPersonalCalendarMessage): Promise<CalendarSyncReport> {
    const now = this.now();
    const previous = this.journal.last(message.owner);
    if (!message.force && previous && now - Date.parse(previous.syncedAt) < MINIMUM_INTERVAL_MS) return previous;

    let connection = await this.connections.find(message.owner);
    const address = await this.feeds.find(message.owner);
    const source: CalendarSyncSource = connection ? 'google' : address ? 'ical' : 'none';
    if (source === 'none') {
      this.journal.forget(message.owner);
      return this.report(now, { source, googleConnected: false, feedConnected: false });
    }

    const window = CalendarTimeWindow.create(
      new Date(now - CALENDAR_SYNC_DAYS_BACK * DAY_MS).toISOString(),
      new Date(now + CALENDAR_SYNC_DAYS_AHEAD * DAY_MS).toISOString(),
    );
    const range = intervalOf(window);
    let attention: CalendarSyncAttention = null;
    let notice = '';
    let published: CalendarSyncReport['published'] = null;
    let busy: BusyInterval[] | null = null;
    let slots: readonly CalendarSessionSlot[] = [];

    try {
      slots = await this.schedule.slots(message.owner, window);
    } catch (error) {
      if (!(error instanceof DomainError)) throw error;
      attention = 'unreachable';
      notice = error.message;
    }

    if (connection && attention === null) {
      try {
        if (connection.grant.needsRefresh(now)) {
          connection = connection.renew(await this.google.refresh(connection.client, connection.grant));
          await this.connections.save(message.owner, connection);
        }
        if (connection.autoPublish) {
          const fingerprint = calendarScheduleFingerprint(slots);
          if (fingerprint !== connection.publishedFingerprint) {
            const result = await this.google.publish(message.owner, connection, slots, window);
            connection = connection.markPublished(Timestamp.now(), fingerprint);
            await this.connections.save(message.owner, connection);
            published = { changed: result.published, removed: result.removed };
          }
        }
        busy = (await this.google.busy(connection.grant, window)).map(intervalOf);
      } catch (error) {
        if (!(error instanceof GoogleCalendarAccessError)) throw error;
        attention = error instanceof GoogleCalendarReauthorizationRequiredError ? 'reauthorize' : 'unreachable';
        notice = error.message;
      }
    }

    if (address && attention !== 'reauthorize') {
      try {
        const reading = readPersonalCalendarFeed(await this.feedReader.read(address), range, {
          ownEventUidSuffix: AGENDA_EVENT_UID_SUFFIX,
        });
        busy = [...(busy ?? []), ...reading.busy];
      } catch (error) {
        if (!(error instanceof DomainError)) throw error;
        if (attention === null) {
          attention = 'unreachable';
          notice = error.message;
        }
      }
    }

    // Si esta pasada no pudo leer ocupaciones, se conservan las últimas conocidas.
    const known =
      busy !== null
        ? mergeBusy(busy)
        : (previous?.busy ?? []).map((period) => ({ start: Date.parse(period.start), end: Date.parse(period.end) }));
    // Lo que coincide exactamente con las propias sesiones es la agenda anotada en el
    // calendario personal, no un compromiso distinto: ni se pinta ni se avisa.
    const clipped = personalBusyBeyondSessions(
      known.filter((interval) => interval.end > range.start && interval.start < range.end),
      slots.map((slot) => intervalOf(slot.time)),
    ).slice(0, MAX_BUSY_PERIODS);

    const conflicts: CalendarConflict[] = [];
    for (const slot of slots) {
      const time = intervalOf(slot.time);
      if (time.end <= now) continue;
      if (clipped.some((interval) => interval.start < time.end && time.start < interval.end)) {
        conflicts.push({
          bookingId: slot.booking.toString(),
          start: new Date(time.start).toISOString(),
          end: new Date(time.end).toISOString(),
        });
      }
    }

    const report = this.report(now, {
      source,
      googleConnected: Boolean(connection),
      feedConnected: Boolean(address),
      autoPublish: connection?.autoPublish ?? false,
      published,
      busy: clipped.map((interval) => ({
        start: new Date(interval.start).toISOString(),
        end: new Date(interval.end).toISOString(),
      })),
      conflicts,
      attention,
      message: notice,
    });
    this.journal.record(message.owner, report);
    return report;
  }

  private report(
    now: number,
    fields: Partial<CalendarSyncReport> & Pick<CalendarSyncReport, 'source' | 'googleConnected' | 'feedConnected'>,
  ): CalendarSyncReport {
    const busy: CalendarBusyPeriod[] = fields.busy ?? [];
    return {
      syncedAt: new Date(now).toISOString(),
      autoPublish: false,
      published: null,
      conflicts: [],
      attention: null,
      message: '',
      ...fields,
      busy,
    };
  }
}
