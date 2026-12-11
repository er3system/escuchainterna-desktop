/**
 * Puerto para generar ligas de videollamada. El adaptador local genera ligas
 * simuladas; al conectar Google se sustituye por un adaptador de Meet real.
 * `null` = esta instalación no ofrece videollamada (programa de PC).
 */
export interface MeetingLinkProvider {
  createMeetingLink(bookingId: string): string | null;
}
