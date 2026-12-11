'use server';
import { revalidatePath } from 'next/cache';
import { requireClinicalConfigAccess } from '@/shared/infrastructure/auth/dataOwner';
import { isDesktopEdition } from '@/shared/infrastructure/config/desktopEdition';
import { DomainError } from '@/shared/domain/DomainError';
import {
  AutoPublishCalendarMessage,
  CalendarOwnerMessage,
  ConnectGoogleCalendarMessage,
  PublishCalendarMessage,
  ReconnectGoogleCalendarMessage,
} from '@/contexts/practitioner/application/google-calendar/GoogleCalendarMessages';
import { ConnectCalendarFeedMessage } from '@/contexts/practitioner/application/connect-calendar-feed/ConnectCalendarFeedMessage';
import { SyncPersonalCalendarMessage } from '@/contexts/practitioner/application/sync-personal-calendar/SyncPersonalCalendarMessage';
import {
  calendarSyncJournal,
  createConnectCalendarFeed,
  createSyncPersonalCalendar,
} from '@/contexts/practitioner/infrastructure/calendar-feed/createCalendarSync';
import {
  createGoogleCalendarConsultation,
  withCalendarOwner,
} from '@/contexts/practitioner/infrastructure/google-calendar/createGoogleCalendarConsultation';
import { GoogleCalendarAccessError } from '@/contexts/practitioner/domain/errors/GoogleCalendarAccessError';

export interface GoogleCalendarActionState {
  url?: string;
  ok?: string;
  error?: string;
  conflicts?: Array<{ start: string; end: string }>;
}

const plural = (count: number, one: string, many: string): string => `${count} ${count === 1 ? one : many}`;

export async function googleCalendarAction(
  _previous: GoogleCalendarActionState,
  form: FormData,
): Promise<GoogleCalendarActionState> {
  if (!isDesktopEdition()) return { error: 'Esta conexión está disponible en la aplicación de PC.' };
  const ownerUserId = await requireClinicalConfigAccess();
  try {
    const useCase = createGoogleCalendarConsultation();
    const ownerMessage = new CalendarOwnerMessage(ownerUserId);
    const origin = process.env.APP_URL ?? '';
    const authorized = form.get('authorized') === 'on';
    const result = await withCalendarOwner(ownerMessage.owner, async (): Promise<GoogleCalendarActionState> => {
      // Dentro de la cola del dueño: la sincronización se llama directo, nunca anidando otra cola.
      const syncNow = () => createSyncPersonalCalendar().execute(new SyncPersonalCalendarMessage(ownerUserId, true));
      const intent = String(form.get('intent') ?? 'connect');

      if (intent === 'disconnect') {
        await useCase.disconnect(ownerMessage);
        calendarSyncJournal().forget(ownerMessage.owner);
        return {
          ok: 'Acceso eliminado de esta consulta. El calendario y los eventos siguen en Google; puedes revocar los permisos desde tu cuenta de Google.',
        };
      }
      if (intent === 'connect') {
        return {
          url: useCase.connect(
            new ConnectGoogleCalendarMessage(
              ownerUserId,
              String(form.get('client_id') ?? ''),
              String(form.get('client_secret') ?? ''),
              origin,
              authorized,
            ),
          ),
        };
      }
      if (intent === 'reconnect') {
        return { url: await useCase.reconnect(new ReconnectGoogleCalendarMessage(ownerUserId, origin)) };
      }
      if (intent === 'auto-on') {
        await useCase.setAutoPublish(new AutoPublishCalendarMessage(ownerUserId, true, authorized));
        const report = await syncNow();
        if (report.attention) return { ok: `Sincronización automática activada. ${report.message}` };
        return {
          ok: `Sincronización automática activada: ${plural(report.published?.changed ?? 0, 'horario publicado', 'horarios publicados')} ahora. A partir de aquí se actualiza sola mientras el programa esté abierto.`,
        };
      }
      if (intent === 'auto-off') {
        await useCase.setAutoPublish(new AutoPublishCalendarMessage(ownerUserId, false, false));
        await syncNow();
        return { ok: 'Sincronización automática desactivada. Los horarios ya publicados siguen en Google.' };
      }
      if (intent === 'feed-connect') {
        const check = await createConnectCalendarFeed().execute(
          new ConnectCalendarFeedMessage(ownerUserId, String(form.get('feed_address') ?? '')),
        );
        await syncNow();
        return {
          ok: `Listo: se leyó tu calendario (${plural(check.upcoming, 'ocupación', 'ocupaciones')} en los próximos 60 días). Verás los cruces en la Agenda.${check.secret ? '' : ' Usaste la dirección pública: solo funciona mientras ese calendario sea público.'}`,
        };
      }
      if (intent === 'feed-disconnect') {
        await createConnectCalendarFeed().disconnect(ownerMessage.owner);
        await syncNow();
        return { ok: 'Se dejó de leer tu calendario personal y se borró la dirección guardada.' };
      }

      const message = new PublishCalendarMessage(
        ownerUserId,
        String(form.get('start') ?? ''),
        String(form.get('end') ?? ''),
        authorized,
      );
      if (intent === 'availability') {
        const availability = await useCase.availability(message);
        return {
          ok: `Consulta completada: ${availability.conflicts.length} de ${availability.sessions} sesiones coinciden con horarios ocupados de tu calendario principal.`,
          conflicts: availability.conflicts,
        };
      }
      if (intent !== 'publish') throw new GoogleCalendarAccessError('Operación de Calendar no reconocida.');
      const publication = await useCase.publish(message);
      return {
        ok: `${publication.published} horarios publicados o actualizados, ${publication.unchanged} sin cambios y ${publication.removed} retirados del intervalo elegido.`,
      };
    });
    for (const path of ['/agenda', '/configuracion/google-calendar', '/configuracion/integraciones']) {
      revalidatePath(path);
    }
    return result;
  } catch (error) {
    return {
      error:
        error instanceof DomainError
          ? error.message
          : 'No se pudo completar la operación. Revisa tu configuración y vuelve a intentar.',
    };
  }
}
