import type { CalendarFeedReader } from '../../domain/CalendarFeedReader';
import { CalendarFeedUnavailableError } from '../../domain/errors/CalendarFeedUnavailableError';
import type { CalendarFeedAddress } from '../../domain/value-objects/CalendarFeedAddress';

const MAX_FEED_BYTES = 5 * 1024 * 1024;
const TIMEOUT_MS = 15_000;

/**
 * Descarga el calendario personal desde Google. Sin redirecciones, sin caché,
 * con tiempo y tamaño acotados. La dirección (un secreto) nunca aparece en
 * mensajes de error ni en registros.
 */
export class HttpCalendarFeedReader implements CalendarFeedReader {
  public constructor(private readonly send: typeof fetch = fetch) {}

  public async read(address: CalendarFeedAddress): Promise<string> {
    let response: Response;
    try {
      response = await this.send(address.toString(), {
        method: 'GET',
        redirect: 'error',
        cache: 'no-store',
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
        headers: { Accept: 'text/calendar' },
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch {
      throw new CalendarFeedUnavailableError();
    }
    if (response.status === 404 || response.status === 403 || response.status === 401) {
      throw new CalendarFeedUnavailableError(
        'Google ya no reconoce esa dirección. Si la restableciste, copia la nueva dirección secreta y pégala otra vez.',
      );
    }
    if (!response.ok) throw new CalendarFeedUnavailableError();
    const declared = Number(response.headers.get('content-length') ?? 0);
    if (declared > MAX_FEED_BYTES) {
      throw new CalendarFeedUnavailableError('Ese calendario es demasiado grande para leerlo aquí.');
    }
    let text: string;
    try {
      text = await response.text();
    } catch {
      throw new CalendarFeedUnavailableError();
    }
    if (text.length > MAX_FEED_BYTES) {
      throw new CalendarFeedUnavailableError('Ese calendario es demasiado grande para leerlo aquí.');
    }
    return text;
  }
}
