import { describe, expect, it } from 'vitest';
import { UUID } from '@haskou/value-objects';
import {
  AGENDA_EVENT_UID_SUFFIX,
  renderAgendaCalendarFile,
} from '@/contexts/practitioner/domain/AgendaCalendarFile';
import { CalendarSessionSlot } from '@/contexts/practitioner/domain/CalendarSessionSlot';
import { readPersonalCalendarFeed } from '@/contexts/practitioner/domain/PersonalCalendarFeed';
import { calendarScheduleFingerprint } from '@/contexts/practitioner/domain/calendarScheduleFingerprint';
import { personalBusyBeyondSessions } from '@/contexts/practitioner/domain/personalBusyBeyondSessions';
import { InvalidCalendarFeedAddressError } from '@/contexts/practitioner/domain/errors/InvalidCalendarFeedAddressError';
import { CalendarFeedAddress } from '@/contexts/practitioner/domain/value-objects/CalendarFeedAddress';
import { CalendarTimeWindow } from '@/contexts/practitioner/domain/value-objects/CalendarTimeWindow';
import { ExportAgendaCalendar } from '@/contexts/practitioner/application/export-agenda-calendar/ExportAgendaCalendar';
import { Sha256CalendarEventIdentity } from '@/contexts/practitioner/infrastructure/calendar-feed/Sha256CalendarEventIdentity';

const utc = (value: string): number => Date.parse(value);
const now = utc('2026-10-01T12:00:00Z');
const window = { start: utc('2026-10-01T00:00:00Z'), end: utc('2026-11-01T00:00:00Z') };

describe('archivo .ics de la agenda', () => {
  it('lleva solo título genérico, inicio y fin, en orden y con saltos CRLF', () => {
    const file = renderAgendaCalendarFile(
      [
        { id: 'ei-b', start: utc('2026-10-07T15:00:00Z'), end: utc('2026-10-07T16:00:00Z') },
        { id: 'ei-a', start: utc('2026-10-06T15:00:00Z'), end: utc('2026-10-06T15:50:00Z') },
      ],
      now,
    );
    expect(file.startsWith('BEGIN:VCALENDAR\r\nVERSION:2.0\r\n')).toBe(true);
    expect(file.endsWith('END:VCALENDAR\r\n')).toBe(true);
    expect(file.replace(/\r\n/g, '')).not.toContain('\n');
    expect(file.indexOf('UID:ei-a')).toBeLessThan(file.indexOf('UID:ei-b'));
    expect(file).toContain(`UID:ei-a${AGENDA_EVENT_UID_SUFFIX}`);
    expect(file).toContain('DTSTAMP:20261001T120000Z');
    expect(file).toContain('LAST-MODIFIED:20261001T120000Z');
    // Una exportación posterior lleva una secuencia mayor (permite actualizar al reimportar).
    const sequenceOf = (text: string): number => Number(/SEQUENCE:(\d+)/.exec(text)?.[1]);
    expect(sequenceOf(renderAgendaCalendarFile([{ id: 'ei-a', start: 1, end: 2 }], now + 120_000))).toBe(
      sequenceOf(file) + 2,
    );
    expect(file).toContain('DTSTART:20261006T150000Z');
    expect(file).toContain('DTEND:20261006T155000Z');
    expect(file.match(/SUMMARY:Sesión de consulta/g)).toHaveLength(2);
    expect(file).toContain('CLASS:PRIVATE');
    const properties = new Set(file.split('\r\n').map((line) => line.split(/[:;]/)[0]));
    for (const forbidden of ['DESCRIPTION', 'LOCATION', 'ATTENDEE', 'ORGANIZER', 'URL']) {
      expect(properties.has(forbidden)).toBe(false);
    }
  });

  it('descarta identificadores extraños e intervalos vacíos en vez de escribirlos', () => {
    const file = renderAgendaCalendarFile(
      [
        { id: 'con espacio\r\nSUMMARY:inyectado', start: utc('2026-10-06T15:00:00Z'), end: utc('2026-10-06T16:00:00Z') },
        { id: 'ei-vacio', start: utc('2026-10-06T15:00:00Z'), end: utc('2026-10-06T15:00:00Z') },
      ],
      now,
    );
    expect(file).not.toContain('BEGIN:VEVENT');
    expect(file).not.toContain('inyectado');
  });

  it('lo que exporta la app se puede leer de vuelta, y se reconoce como propio', () => {
    const file = renderAgendaCalendarFile(
      [{ id: 'ei-a', start: utc('2026-10-06T15:00:00Z'), end: utc('2026-10-06T16:00:00Z') }],
      now,
    );
    expect(readPersonalCalendarFeed(file, window).busy).toEqual([
      { start: utc('2026-10-06T15:00:00Z'), end: utc('2026-10-06T16:00:00Z') },
    ]);
    expect(readPersonalCalendarFeed(file, window, { ownEventUidSuffix: AGENDA_EVENT_UID_SUFFIX }).busy).toEqual([]);
  });

  it('el caso de uso exporta los horarios del dueño sin revelar los identificadores locales', async () => {
    const owner = new UUID('11111111-1111-4111-8111-111111111111');
    const booking = new UUID('22222222-2222-4222-8222-222222222222');
    const requested: Array<{ start: string; end: string }> = [];
    const schedule = {
      slots: async (_owner: UUID, period: CalendarTimeWindow) => {
        requested.push(period.toPrimitives());
        return [new CalendarSessionSlot(booking, CalendarTimeWindow.create('2026-10-06T15:00:00Z', '2026-10-06T16:00:00Z'))];
      },
    };
    const exported = await new ExportAgendaCalendar(schedule, new Sha256CalendarEventIdentity(), () => now).execute(owner);
    expect(exported.sessions).toBe(1);
    expect(exported.content).toContain('DTSTART:20261006T150000Z');
    expect(exported.content).toMatch(/UID:ei[0-9a-f]{64}@sesiones\.escuchainterna\.local/);
    expect(exported.content).not.toContain(booking.toString());
    expect(exported.content).not.toContain(owner.toString());
    expect(requested).toEqual([{ start: '2026-09-24T12:00:00.000Z', end: '2027-01-19T12:00:00.000Z' }]);
  });
});

describe('dirección iCal del calendario personal', () => {
  const secret =
    'https://calendar.google.com/calendar/ical/persona%40example.test/private-0123456789abcdef0123456789abcdef/basic.ics';

  it('acepta la dirección secreta de Google (también pegada como webcal) y distingue la pública', () => {
    expect(CalendarFeedAddress.create(`  ${secret}\n`).toString()).toBe(secret);
    expect(CalendarFeedAddress.create(secret).isSecret()).toBe(true);
    expect(CalendarFeedAddress.create(secret.replace('https://', 'webcal://')).toString()).toBe(secret);
    const open = CalendarFeedAddress.create(
      'https://calendar.google.com/calendar/ical/persona%40example.test/public/basic.ics',
    );
    expect(open.isSecret()).toBe(false);
  });

  it.each([
    '',
    'calendar.google.com/calendar/ical/x/public/basic.ics',
    secret.replace('https://', 'http://'),
    secret.replace('calendar.google.com', 'calendar.google.com.evil.test'),
    secret.replace('calendar.google.com', 'evil.test'),
    secret.replace('calendar.google.com', 'calendar.google.com:8443'),
    secret.replace('https://', 'https://user:pass@'),
    `${secret}?token=1`,
    `${secret}#x`,
    secret.replace('basic.ics', 'otro.ics'),
    secret.replace('/calendar/ical/', '/calendar/ical/extra/'),
    secret.replace('/calendar/ical/', '/otro/calendar/ical/'),
    'https://calendar.google.com/calendar/u/0/r/settings',
    'https://calendar.google.com/calendar/embed?src=persona%40example.test',
    `${secret} https://evil.test`,
    'file:///C:/calendario.ics',
  ])('rechaza %s', (candidate) => {
    expect(() => CalendarFeedAddress.create(candidate)).toThrow(InvalidCalendarFeedAddressError);
  });
});

describe('ocupaciones personales que no son las propias sesiones', () => {
  const at = (start: number, end: number) => ({ start, end });
  it('descarta lo que una o varias sesiones seguidas cubren exactamente', () => {
    expect(personalBusyBeyondSessions([at(10, 11)], [at(10, 11)])).toEqual([]);
    expect(personalBusyBeyondSessions([at(10, 12)], [at(11, 12), at(10, 11)])).toEqual([]);
    expect(personalBusyBeyondSessions([at(10, 12)], [at(10, 11), at(10, 12)])).toEqual([]);
  });
  it('conserva cualquier ocupación con tiempo que ninguna sesión explica', () => {
    expect(personalBusyBeyondSessions([at(10, 11)], [])).toEqual([at(10, 11)]);
    expect(personalBusyBeyondSessions([at(10, 12)], [at(10, 11)])).toEqual([at(10, 12)]); // sobra al final
    expect(personalBusyBeyondSessions([at(9, 11)], [at(10, 11)])).toEqual([at(9, 11)]); // sobra al principio
    expect(personalBusyBeyondSessions([at(10, 13)], [at(10, 11), at(12, 13)])).toEqual([at(10, 13)]); // hueco
    expect(personalBusyBeyondSessions([at(10, 11)], [at(10, 12)])).toEqual([at(10, 11)]); // la sesión es más larga
    expect(personalBusyBeyondSessions([at(10, 11), at(14, 15)], [at(10, 11)])).toEqual([at(14, 15)]);
  });
});

describe('huella de los horarios publicables', () => {
  const slot = (id: string, start: string, end: string): CalendarSessionSlot =>
    new CalendarSessionSlot(new UUID(id), CalendarTimeWindow.create(start, end));
  const first = slot('11111111-1111-4111-8111-111111111111', '2026-10-06T15:00:00Z', '2026-10-06T16:00:00Z');
  const second = slot('22222222-2222-4222-8222-222222222222', '2026-10-07T15:00:00Z', '2026-10-07T16:00:00Z');

  it('no depende del orden y cambia al mover, quitar o añadir una sesión', () => {
    const base = calendarScheduleFingerprint([first, second]);
    expect(calendarScheduleFingerprint([second, first])).toBe(base);
    expect(calendarScheduleFingerprint([first])).not.toBe(base);
    expect(calendarScheduleFingerprint([])).not.toBe(base);
    const moved = slot('22222222-2222-4222-8222-222222222222', '2026-10-07T16:00:00Z', '2026-10-07T17:00:00Z');
    expect(calendarScheduleFingerprint([first, moved])).not.toBe(base);
    expect(calendarScheduleFingerprint([])).toBe(calendarScheduleFingerprint([]));
    expect(base).not.toContain('11111111');
  });
});
