import { ConnectCalendarFeed } from '../../application/connect-calendar-feed/ConnectCalendarFeed';
import { ExportAgendaCalendar } from '../../application/export-agenda-calendar/ExportAgendaCalendar';
import { SyncPersonalCalendar } from '../../application/sync-personal-calendar/SyncPersonalCalendar';
import type { CalendarSyncJournal } from '../../domain/CalendarSyncJournal';
import { HttpGoogleCalendarGateway } from '../google-calendar/HttpGoogleCalendarGateway';
import { SqliteCalendarFeedRepository } from '../persistence/SqliteCalendarFeedRepository';
import { SqliteCalendarSchedule } from '../persistence/SqliteCalendarSchedule';
import { SqliteGoogleCalendarConnectionRepository } from '../persistence/SqliteGoogleCalendarConnectionRepository';
import { HttpCalendarFeedReader } from './HttpCalendarFeedReader';
import { InMemoryCalendarSyncJournal } from './InMemoryCalendarSyncJournal';
import { Sha256CalendarEventIdentity } from './Sha256CalendarEventIdentity';

const runtime = globalThis as typeof globalThis & { __calendarSyncJournal?: InMemoryCalendarSyncJournal };

/** Compartido entre bundles de Next; vive solo mientras el programa está abierto. */
export function calendarSyncJournal(): CalendarSyncJournal {
  return (runtime.__calendarSyncJournal ??= new InMemoryCalendarSyncJournal());
}

export function createSyncPersonalCalendar(): SyncPersonalCalendar {
  return new SyncPersonalCalendar(
    new SqliteGoogleCalendarConnectionRepository(),
    new HttpGoogleCalendarGateway(),
    new SqliteCalendarSchedule(),
    new SqliteCalendarFeedRepository(),
    new HttpCalendarFeedReader(),
    calendarSyncJournal(),
  );
}

export function createConnectCalendarFeed(): ConnectCalendarFeed {
  return new ConnectCalendarFeed(new SqliteCalendarFeedRepository(), new HttpCalendarFeedReader(), calendarSyncJournal());
}

export function createExportAgendaCalendar(): ExportAgendaCalendar {
  return new ExportAgendaCalendar(new SqliteCalendarSchedule(), new Sha256CalendarEventIdentity());
}
