/**
 * Archivo iCalendar (.ics) con los horarios de la agenda, para importarlo en
 * Google Calendar u otro calendario. Módulo PURO.
 *
 * Contrato de privacidad: cada evento lleva solo el título genérico, el inicio
 * y el fin. Nunca nombres, correos, notas ni ubicaciones.
 */

export const AGENDA_EVENT_TITLE = 'Sesión de consulta';

/** Sufijo de los UID que genera esta app: permite reconocer (y no contar) sus propios eventos. */
export const AGENDA_EVENT_UID_SUFFIX = '@sesiones.escuchainterna.local';

export interface AgendaCalendarEvent {
  /** Identificador opaco y estable de la sesión (nunca el id local ni datos del paciente). */
  id: string;
  /** Milisegundos desde época (UTC). */
  start: number;
  end: number;
}

function utcStamp(epoch: number): string {
  return new Date(epoch).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
}

export function agendaEventUid(id: string): string {
  return `${id}${AGENDA_EVENT_UID_SUFFIX}`;
}

export function renderAgendaCalendarFile(events: readonly AgendaCalendarEvent[], now: number): string {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//EscuchaInterna//Agenda//ES',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'X-WR-CALNAME:EscuchaInterna',
  ];
  const stamp = utcStamp(now);
  // Cada exportación es «más nueva» que la anterior: al reimportar, el calendario
  // de destino puede actualizar la sesión que se movió en vez de conservar la vieja.
  const sequence = Math.max(0, Math.floor((now - Date.UTC(2026, 0, 1)) / 60_000));
  for (const event of [...events].sort((a, b) => a.start - b.start)) {
    if (!(event.end > event.start) || !/^[A-Za-z0-9-]{1,128}$/.test(event.id)) continue;
    lines.push(
      'BEGIN:VEVENT',
      `UID:${agendaEventUid(event.id)}`,
      `DTSTAMP:${stamp}`,
      `LAST-MODIFIED:${stamp}`,
      `SEQUENCE:${sequence}`,
      `DTSTART:${utcStamp(event.start)}`,
      `DTEND:${utcStamp(event.end)}`,
      `SUMMARY:${AGENDA_EVENT_TITLE}`,
      'CLASS:PRIVATE',
      'STATUS:CONFIRMED',
      'TRANSP:OPAQUE',
      'END:VEVENT',
    );
  }
  lines.push('END:VCALENDAR');
  return `${lines.join('\r\n')}\r\n`;
}
