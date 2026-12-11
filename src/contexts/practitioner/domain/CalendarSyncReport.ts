/**
 * Resultado de la última sincronización del calendario personal. Módulo PURO
 * (lo consume la interfaz): solo horarios e identificadores locales de sesión.
 */

/** De dónde salen las ocupaciones personales. */
export type CalendarSyncSource = 'google' | 'ical' | 'none';

/** Qué necesita la persona para que vuelva a funcionar (null = nada). */
export type CalendarSyncAttention = 'reauthorize' | 'unreachable' | null;

export interface CalendarBusyPeriod {
  start: string;
  end: string;
}

export interface CalendarConflict extends CalendarBusyPeriod {
  bookingId: string;
}

export interface CalendarSyncReport {
  source: CalendarSyncSource;
  syncedAt: string;
  /** Hay una cuenta de Google autorizada (aunque no publique sola). */
  googleConnected: boolean;
  /** Hay una dirección iCal guardada. */
  feedConnected: boolean;
  /** La cuenta publica sola los cambios de la agenda. */
  autoPublish: boolean;
  /** null si en esta pasada no hizo falta publicar. */
  published: { changed: number; removed: number } | null;
  /** Ocupaciones del calendario personal en la ventana (sin títulos). */
  busy: CalendarBusyPeriod[];
  /** Sesiones futuras que se cruzan con una ocupación personal. */
  conflicts: CalendarConflict[];
  attention: CalendarSyncAttention;
  message: string;
}
