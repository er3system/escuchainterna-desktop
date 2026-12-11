import { CalendarOwnerMessage } from '@/contexts/practitioner/application/google-calendar/GoogleCalendarMessages';
import { createExportAgendaCalendar } from '@/contexts/practitioner/infrastructure/calendar-feed/createCalendarSync';
import { getActiveAppSessionContext } from '@/shared/infrastructure/auth/dataOwner';
import { isDesktopEdition } from '@/shared/infrastructure/config/desktopEdition';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Descarga la agenda como archivo .ics para importarla en Google Calendar sin
 * conectar ninguna cuenta. Solo horarios con el título «Sesión de consulta».
 */
export async function GET(): Promise<Response> {
  const context = await getActiveAppSessionContext();
  if (!context) return new Response('No autorizado', { status: 401 });
  if (!isDesktopEdition() || context.isAssistant || context.role === 'professor') {
    return new Response('No autorizado', { status: 403 });
  }
  try {
    const exported = await createExportAgendaCalendar().execute(new CalendarOwnerMessage(context.userId).owner);
    return new Response(exported.content, {
      headers: {
        'Content-Type': 'text/calendar; charset=utf-8',
        'Content-Disposition': 'attachment; filename="escuchainterna-agenda.ics"',
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch {
    return new Response('No se pudo preparar el archivo de la agenda.', { status: 503 });
  }
}
