import type { UUID } from '@haskou/value-objects';
import type { CalendarFeedReader } from '../../domain/CalendarFeedReader';
import type { CalendarSyncJournal } from '../../domain/CalendarSyncJournal';
import { readPersonalCalendarFeed } from '../../domain/PersonalCalendarFeed';
import type { CalendarFeedRepository } from '../../domain/repositories/CalendarFeedRepository';
import type { ConnectCalendarFeedMessage } from './ConnectCalendarFeedMessage';

const DAY_MS = 86_400_000;

export interface CalendarFeedCheck {
  /** Ocupaciones encontradas en los próximos 60 días (prueba de que se pudo leer). */
  upcoming: number;
  /** La dirección es la secreta (recomendada) y no la pública del calendario. */
  secret: boolean;
}

/**
 * Guarda la dirección iCal del calendario personal SOLO si se pudo descargar y
 * entender: la comprobación es el propio paso de conexión.
 */
export class ConnectCalendarFeed {
  public constructor(
    private readonly feeds: CalendarFeedRepository,
    private readonly reader: CalendarFeedReader,
    private readonly journal: CalendarSyncJournal,
    private readonly now: () => number = Date.now,
  ) {}

  public async execute(message: ConnectCalendarFeedMessage): Promise<CalendarFeedCheck> {
    const now = this.now();
    const reading = readPersonalCalendarFeed(await this.reader.read(message.address), {
      start: now,
      end: now + 60 * DAY_MS,
    });
    await this.feeds.save(message.owner, message.address);
    this.journal.forget(message.owner);
    return { upcoming: reading.occurrences, secret: message.address.isSecret() };
  }

  /** ¿Hay una dirección guardada? Nunca devuelve la dirección: es un secreto. */
  public async status(owner: UUID): Promise<{ connected: boolean; secret: boolean }> {
    const address = await this.feeds.find(owner);
    return { connected: Boolean(address), secret: address?.isSecret() ?? false };
  }

  /** Deja de leer el calendario personal y borra la dirección guardada. */
  public async disconnect(owner: UUID): Promise<void> {
    await this.feeds.remove(owner);
    this.journal.forget(owner);
  }
}
