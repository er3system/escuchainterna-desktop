import { toCalendarSyncView } from '@/components/calendar-sync/calendarSyncView';
import { SyncPersonalCalendarMessage } from '@/contexts/practitioner/application/sync-personal-calendar/SyncPersonalCalendarMessage';
import { createSyncPersonalCalendar } from '@/contexts/practitioner/infrastructure/calendar-feed/createCalendarSync';
import { withCalendarOwner } from '@/contexts/practitioner/infrastructure/google-calendar/createGoogleCalendarConsultation';
import { getActiveAppSessionContext } from '@/shared/infrastructure/auth/dataOwner';
import { isDesktopEdition } from '@/shared/infrastructure/config/desktopEdition';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Sincronización de fondo del calendario personal mientras el programa está
 * abierto. No modifica el estado del router de Next: devuelve un resumen sin
 * las ocupaciones (esas solo las pinta la Agenda desde el servidor).
 */
export async function POST(request: Request): Promise<Response> {
  const context = await getActiveAppSessionContext();
  if (!context) return new Response('No autorizado', { status: 401 });
  if (!isDesktopEdition() || context.isAssistant || context.role === 'professor') {
    return new Response('No autorizado', { status: 403 });
  }
  const origin = process.env.APP_URL ?? '';
  if (
    !/^http:\/\/127\.0\.0\.1:\d+$/.test(origin) ||
    request.headers.get('host') !== new URL(origin).host ||
    request.headers.get('origin') !== origin ||
    request.headers.get('x-escucha-calendar-sync') !== '1'
  ) {
    return new Response('Solicitud no autorizada', { status: 403 });
  }
  try {
    const force = new URL(request.url).searchParams.get('forzar') === '1';
    const message = new SyncPersonalCalendarMessage(context.userId, force);
    const report = await withCalendarOwner(message.owner, () => createSyncPersonalCalendar().execute(message));
    return Response.json(toCalendarSyncView(report), { headers: { 'Cache-Control': 'private, no-store' } });
  } catch {
    return new Response('No se pudo sincronizar el calendario.', { status: 503 });
  }
}
