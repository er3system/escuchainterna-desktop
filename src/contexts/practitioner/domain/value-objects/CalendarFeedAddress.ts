import { InvalidCalendarFeedAddressError } from '../errors/InvalidCalendarFeedAddressError';

const PATH = /^\/calendar\/ical\/[A-Za-z0-9._%@+-]{3,320}\/(public|private-[0-9a-f]{8,128})\/basic\.ics$/;

/**
 * Dirección iCal de un calendario de Google («dirección secreta en formato
 * iCal»). Es un secreto: quien la tenga puede leer ese calendario. Solo se
 * admite el host de Google por https, para que el programa nunca descargue de
 * otro sitio una dirección pegada por error.
 */
export class CalendarFeedAddress {
  private constructor(private readonly href: string) {}

  public static create(raw: string): CalendarFeedAddress {
    const text = raw.trim().replace(/^webcal:\/\//i, 'https://');
    if (text.length === 0 || text.length > 700 || /\s/.test(text)) throw new InvalidCalendarFeedAddressError();
    let url: URL;
    try {
      url = new URL(text);
    } catch {
      throw new InvalidCalendarFeedAddressError();
    }
    if (
      url.protocol !== 'https:' ||
      url.hostname !== 'calendar.google.com' ||
      url.port !== '' ||
      url.username !== '' ||
      url.password !== '' ||
      url.search !== '' ||
      url.hash !== '' ||
      !PATH.test(url.pathname)
    ) {
      throw new InvalidCalendarFeedAddressError();
    }
    return new CalendarFeedAddress(`https://calendar.google.com${url.pathname}`);
  }

  /** ¿Es la dirección secreta (y no la pública) del calendario? */
  public isSecret(): boolean {
    return /\/private-[0-9a-f]+\/basic\.ics$/.test(this.href);
  }

  /** Solo para el adaptador que la descarga y para guardarla cifrada. */
  public toString(): string {
    return this.href;
  }
}
