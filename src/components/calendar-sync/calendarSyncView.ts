import type {
  CalendarConflict,
  CalendarSyncAttention,
  CalendarSyncReport,
  CalendarSyncSource,
} from '@/contexts/practitioner/domain/CalendarSyncReport';

/**
 * Lo que la interfaz necesita saber de la última sincronización. Módulo PURO
 * (solo tipos del dominio): se puede importar desde componentes de cliente.
 *
 * Las ocupaciones personales no viajan aquí: la Agenda las pinta desde el
 * servidor. `busyVersion` solo dice si cambiaron, para volver a pintarla.
 */
export interface CalendarSyncView {
  source: CalendarSyncSource;
  syncedAt: string;
  googleConnected: boolean;
  feedConnected: boolean;
  autoPublish: boolean;
  published: { changed: number; removed: number } | null;
  busyPeriods: number;
  busyVersion: string;
  conflicts: CalendarConflict[];
  attention: CalendarSyncAttention;
  message: string;
}

/** Pide una sincronización. `detail.force` salta el intervalo mínimo (la agenda acaba de cambiar). */
export const CALENDAR_SYNC_REQUEST_EVENT = 'calendar-sync-request';
/** Llega con `detail: CalendarSyncView | null` (null = no se pudo sincronizar esta vez). */
export const CALENDAR_SYNC_UPDATED_EVENT = 'calendar-sync-updated';

function versionOf(report: CalendarSyncReport): string {
  let hash = 0x811c9dc5;
  for (const period of report.busy) {
    const text = `${period.start}|${period.end};`;
    for (let index = 0; index < text.length; index += 1) {
      hash ^= text.charCodeAt(index);
      hash = Math.imul(hash, 0x01000193) >>> 0;
    }
  }
  return `${report.busy.length}-${hash.toString(16)}`;
}

export function toCalendarSyncView(report: CalendarSyncReport): CalendarSyncView {
  return {
    source: report.source,
    syncedAt: report.syncedAt,
    googleConnected: report.googleConnected,
    feedConnected: report.feedConnected,
    autoPublish: report.autoPublish,
    published: report.published,
    busyPeriods: report.busy.length,
    busyVersion: versionOf(report),
    conflicts: report.conflicts,
    attention: report.attention,
    message: report.message,
  };
}

export function requestCalendarSync(force: boolean): void {
  window.dispatchEvent(new CustomEvent(CALENDAR_SYNC_REQUEST_EVENT, { detail: { force } }));
}
