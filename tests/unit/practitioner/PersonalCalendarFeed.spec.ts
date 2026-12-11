import { describe, expect, it } from 'vitest';
import { readPersonalCalendarFeed, type BusyInterval } from '@/contexts/practitioner/domain/PersonalCalendarFeed';
import { UnreadableCalendarFeedError } from '@/contexts/practitioner/domain/errors/UnreadableCalendarFeedError';

const utc = (value: string): number => Date.parse(value);
const hour = (start: string): BusyInterval => ({ start: utc(start), end: utc(start) + 3_600_000 });
const october: BusyInterval = { start: utc('2026-10-01T00:00:00Z'), end: utc('2026-11-01T00:00:00Z') };
const event = (...lines: string[]): string => ['BEGIN:VEVENT', ...lines, 'END:VEVENT'].join('\r\n');
const calendar = (...events: string[]): string =>
  ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Fixture//ES', ...events, 'END:VCALENDAR'].join('\r\n');

describe('lectura de ocupaciones de un calendario iCal', () => {
  it('extrae solo cuándo: ni títulos ni lugares salen del módulo', () => {
    const reading = readPersonalCalendarFeed(
      calendar(
        event(
          'UID:a@fixture',
          'SUMMARY:Cita médica privada',
          'LOCATION:Clínica Secreta',
          'DESCRIPTION:Detalle confidencial',
          'DTSTART:20261006T150000Z',
          'DTEND:20261006T160000Z',
        ),
      ),
      october,
    );
    expect(reading).toEqual({ busy: [hour('2026-10-06T15:00:00Z')], occurrences: 1 });
    expect(JSON.stringify(reading)).not.toMatch(/Cita|Clínica|confidencial/);
  });

  it('respeta la zona declarada (TZID) y el cambio de hora', () => {
    const bogota = readPersonalCalendarFeed(
      calendar(event('UID:b', 'DTSTART;TZID=America/Bogota:20261006T100000', 'DTEND;TZID=America/Bogota:20261006T110000')),
      october,
    );
    expect(bogota.busy).toEqual([hour('2026-10-06T15:00:00Z')]);

    // Madrid cambia a horario de verano el 29 de marzo de 2026: la misma hora local es otra hora UTC.
    const madrid = readPersonalCalendarFeed(
      calendar(
        event(
          'UID:c',
          'DTSTART;TZID=Europe/Madrid:20260327T100000',
          'DTEND;TZID=Europe/Madrid:20260327T110000',
          'RRULE:FREQ=WEEKLY;COUNT=2',
        ),
      ),
      { start: utc('2026-03-20T00:00:00Z'), end: utc('2026-04-10T00:00:00Z') },
    );
    expect(madrid.busy).toEqual([hour('2026-03-27T09:00:00Z'), hour('2026-04-03T08:00:00Z')]);
  });

  it('usa la zona del equipo para horas flotantes, días completos y zonas desconocidas', () => {
    const options = { timeZone: 'America/Bogota' };
    const floating = readPersonalCalendarFeed(
      calendar(event('UID:d', 'DTSTART:20261006T100000', 'DTEND:20261006T110000')),
      october,
      options,
    );
    expect(floating.busy).toEqual([hour('2026-10-06T15:00:00Z')]);

    const unknownZone = readPersonalCalendarFeed(
      calendar(
        event('UID:e', 'DTSTART;TZID="Zona Inventada":20261006T100000', 'DTEND;TZID="Zona Inventada":20261006T110000'),
      ),
      october,
      options,
    );
    expect(unknownZone.busy).toEqual([hour('2026-10-06T15:00:00Z')]);

    const allDay = readPersonalCalendarFeed(
      calendar(
        event('UID:f', 'DTSTART;VALUE=DATE:20261006', 'DTEND;VALUE=DATE:20261008'),
        event('UID:g', 'DTSTART;VALUE=DATE:20261020'),
      ),
      october,
      options,
    );
    expect(allDay.busy).toEqual([
      { start: utc('2026-10-06T05:00:00Z'), end: utc('2026-10-08T05:00:00Z') },
      { start: utc('2026-10-20T05:00:00Z'), end: utc('2026-10-21T05:00:00Z') },
    ]);
  });

  it('acepta DURATION, líneas plegadas y no confunde los campos de una alarma con los del evento', () => {
    const reading = readPersonalCalendarFeed(
      calendar(
        event(
          'UID:h',
          'DTSTART:20261006T1500',
          ' 00Z',
          'DURATION:PT1H30M',
          'BEGIN:VALARM',
          'ACTION:DISPLAY',
          'TRIGGER:-PT15M',
          'DURATION:PT5M',
          'END:VALARM',
        ),
      ),
      october,
    );
    expect(reading.busy).toEqual([{ start: utc('2026-10-06T15:00:00Z'), end: utc('2026-10-06T16:30:00Z') }]);
  });

  it('expande series diarias con intervalo y COUNT, contando desde el inicio de la serie', () => {
    const feed = calendar(
      event('UID:i', 'DTSTART:20261005T140000Z', 'DTEND:20261005T150000Z', 'RRULE:FREQ=DAILY;INTERVAL=2;COUNT=3'),
    );
    expect(readPersonalCalendarFeed(feed, october).busy).toEqual([
      hour('2026-10-05T14:00:00Z'),
      hour('2026-10-07T14:00:00Z'),
      hour('2026-10-09T14:00:00Z'),
    ]);
    // La ventana empieza a mitad de la serie: COUNT sigue contando las anteriores.
    expect(readPersonalCalendarFeed(feed, { start: utc('2026-10-08T00:00:00Z'), end: october.end }).busy).toEqual([
      hour('2026-10-09T14:00:00Z'),
    ]);
  });

  it('expande series semanales por días, quincenales y con UNTIL', () => {
    const weekly = readPersonalCalendarFeed(
      calendar(
        event(
          'UID:j',
          'DTSTART:20261007T140000Z', // miércoles
          'DTEND:20261007T150000Z',
          'RRULE:FREQ=WEEKLY;BYDAY=MO,WE;UNTIL=20261014T235959Z',
        ),
      ),
      october,
    );
    expect(weekly.busy).toEqual([
      hour('2026-10-07T14:00:00Z'),
      hour('2026-10-12T14:00:00Z'),
      hour('2026-10-14T14:00:00Z'),
    ]);

    const biweekly = readPersonalCalendarFeed(
      calendar(
        event('UID:k', 'DTSTART:20261006T100000Z', 'DTEND:20261006T110000Z', 'RRULE:FREQ=WEEKLY;INTERVAL=2;BYDAY=TU'),
      ),
      { start: october.start, end: utc('2026-11-10T00:00:00Z') },
    );
    expect(biweekly.busy).toEqual([
      hour('2026-10-06T10:00:00Z'),
      hour('2026-10-20T10:00:00Z'),
      hour('2026-11-03T10:00:00Z'),
    ]);
  });

  it('expande series mensuales (día del mes, n-ésimo día de la semana, último) y anuales', () => {
    const quarter: BusyInterval = { start: october.start, end: utc('2027-01-01T00:00:00Z') };
    const byMonthDay = readPersonalCalendarFeed(
      calendar(
        event('UID:l', 'DTSTART:20261015T100000Z', 'DTEND:20261015T110000Z', 'RRULE:FREQ=MONTHLY;BYMONTHDAY=15'),
      ),
      quarter,
    );
    expect(byMonthDay.busy).toEqual([
      hour('2026-10-15T10:00:00Z'),
      hour('2026-11-15T10:00:00Z'),
      hour('2026-12-15T10:00:00Z'),
    ]);

    const secondTuesday = readPersonalCalendarFeed(
      calendar(event('UID:m', 'DTSTART:20261013T100000Z', 'DTEND:20261013T110000Z', 'RRULE:FREQ=MONTHLY;BYDAY=2TU')),
      quarter,
    );
    expect(secondTuesday.busy).toEqual([
      hour('2026-10-13T10:00:00Z'),
      hour('2026-11-10T10:00:00Z'),
      hour('2026-12-08T10:00:00Z'),
    ]);

    const lastFriday = readPersonalCalendarFeed(
      calendar(
        event('UID:n', 'DTSTART:20261030T100000Z', 'DTEND:20261030T110000Z', 'RRULE:FREQ=MONTHLY;BYDAY=-1FR;COUNT=2'),
      ),
      quarter,
    );
    expect(lastFriday.busy).toEqual([hour('2026-10-30T10:00:00Z'), hour('2026-11-27T10:00:00Z')]);

    // Día 31: los meses sin 31 se saltan y no consumen COUNT.
    const day31 = readPersonalCalendarFeed(
      calendar(event('UID:o', 'DTSTART:20260131T100000Z', 'DTEND:20260131T110000Z', 'RRULE:FREQ=MONTHLY;COUNT=3')),
      { start: utc('2026-01-01T00:00:00Z'), end: utc('2026-07-01T00:00:00Z') },
    );
    expect(day31.busy).toEqual([
      hour('2026-01-31T10:00:00Z'),
      hour('2026-03-31T10:00:00Z'),
      hour('2026-05-31T10:00:00Z'),
    ]);

    const yearly = readPersonalCalendarFeed(
      calendar(event('UID:p', 'DTSTART;VALUE=DATE:20200214', 'RRULE:FREQ=YEARLY')),
      { start: utc('2026-02-01T00:00:00Z'), end: utc('2026-03-01T00:00:00Z') },
      { timeZone: 'UTC' },
    );
    expect(yearly.busy).toEqual([{ start: utc('2026-02-14T00:00:00Z'), end: utc('2026-02-15T00:00:00Z') }]);
  });

  it('una regla que no entiende se reduce a la primera ocurrencia (nunca inventa avisos)', () => {
    const reading = readPersonalCalendarFeed(
      calendar(
        event('UID:q', 'DTSTART:20261005T100000Z', 'DTEND:20261005T110000Z', 'RRULE:FREQ=MONTHLY;BYDAY=MO;BYSETPOS=1'),
        event('UID:r', 'DTSTART:20261006T100000Z', 'DTEND:20261006T110000Z', 'RRULE:FREQ=HOURLY;COUNT=5'),
      ),
      { start: october.start, end: utc('2027-01-01T00:00:00Z') },
    );
    expect(reading.busy).toEqual([hour('2026-10-05T10:00:00Z'), hour('2026-10-06T10:00:00Z')]);
  });

  it('quita las fechas excluidas y sustituye la ocurrencia que se movió o canceló', () => {
    const excluded = readPersonalCalendarFeed(
      calendar(
        event(
          'UID:s',
          'DTSTART:20261005T140000Z',
          'DTEND:20261005T150000Z',
          'RRULE:FREQ=DAILY;COUNT=4',
          'EXDATE:20261006T140000Z',
        ),
      ),
      october,
    );
    expect(excluded.busy.map((interval) => new Date(interval.start).toISOString().slice(0, 10))).toEqual([
      '2026-10-05',
      '2026-10-07',
      '2026-10-08',
    ]);

    const series = event('UID:t', 'DTSTART:20261006T100000Z', 'DTEND:20261006T110000Z', 'RRULE:FREQ=WEEKLY;COUNT=3');
    const moved = readPersonalCalendarFeed(
      calendar(
        series,
        event('UID:t', 'RECURRENCE-ID:20261013T100000Z', 'DTSTART:20261014T160000Z', 'DTEND:20261014T170000Z'),
      ),
      october,
    );
    expect(moved.busy).toEqual([
      hour('2026-10-06T10:00:00Z'),
      hour('2026-10-14T16:00:00Z'),
      hour('2026-10-20T10:00:00Z'),
    ]);

    const cancelled = readPersonalCalendarFeed(
      calendar(
        series,
        event(
          'UID:t',
          'RECURRENCE-ID:20261013T100000Z',
          'DTSTART:20261013T100000Z',
          'DTEND:20261013T110000Z',
          'STATUS:CANCELLED',
        ),
      ),
      october,
    );
    expect(cancelled.busy).toEqual([hour('2026-10-06T10:00:00Z'), hour('2026-10-20T10:00:00Z')]);
  });

  it('no cuenta lo cancelado, lo marcado como disponible ni las sesiones que exportó la propia app', () => {
    const reading = readPersonalCalendarFeed(
      calendar(
        event('UID:u', 'DTSTART:20261006T100000Z', 'DTEND:20261006T110000Z', 'STATUS:CANCELLED'),
        event('UID:v', 'DTSTART:20261007T100000Z', 'DTEND:20261007T110000Z', 'TRANSP:TRANSPARENT'),
        event('UID:eiabc@sesiones.escuchainterna.local', 'DTSTART:20261008T100000Z', 'DTEND:20261008T110000Z'),
        event('UID:w', 'DTSTART:20261009T100000Z', 'DTEND:20261009T110000Z'),
      ),
      october,
      { ownEventUidSuffix: '@sesiones.escuchainterna.local' },
    );
    expect(reading.busy).toEqual([hour('2026-10-09T10:00:00Z')]);
  });

  it('fusiona solapes, recorta a la ventana y descarta lo que queda fuera', () => {
    const reading = readPersonalCalendarFeed(
      calendar(
        event('UID:x1', 'DTSTART:20260930T230000Z', 'DTEND:20261001T010000Z'),
        event('UID:x2', 'DTSTART:20261006T100000Z', 'DTEND:20261006T110000Z'),
        event('UID:x3', 'DTSTART:20261006T103000Z', 'DTEND:20261006T120000Z'),
        event('UID:x4', 'DTSTART:20261006T120000Z', 'DTEND:20261006T130000Z'),
        event('UID:x5', 'DTSTART:20261201T100000Z', 'DTEND:20261201T110000Z'),
        event('UID:x6', 'DTSTART:20261010T100000Z', 'DTEND:20261010T100000Z'),
      ),
      october,
    );
    expect(reading.busy).toEqual([
      { start: october.start, end: utc('2026-10-01T01:00:00Z') },
      { start: utc('2026-10-06T10:00:00Z'), end: utc('2026-10-06T13:00:00Z') },
    ]);
    expect(reading.occurrences).toBe(4);
  });

  it('rechaza lo que no es un calendario (p. ej. una página de inicio de sesión)', () => {
    expect(() => readPersonalCalendarFeed('<!doctype html><title>Iniciar sesión</title>', october)).toThrow(
      UnreadableCalendarFeedError,
    );
    expect(() => readPersonalCalendarFeed('', october)).toThrow('dirección secreta');
    expect(readPersonalCalendarFeed(calendar(), october)).toEqual({ busy: [], occurrences: 0 });
  });
});
