import { describe, expect, it, vi } from 'vitest';
import { Email, UUID } from '@haskou/value-objects';
import { SyncPersonalCalendar } from '@/contexts/practitioner/application/sync-personal-calendar/SyncPersonalCalendar';
import { SyncPersonalCalendarMessage } from '@/contexts/practitioner/application/sync-personal-calendar/SyncPersonalCalendarMessage';
import { ConnectCalendarFeed } from '@/contexts/practitioner/application/connect-calendar-feed/ConnectCalendarFeed';
import { ConnectCalendarFeedMessage } from '@/contexts/practitioner/application/connect-calendar-feed/ConnectCalendarFeedMessage';
import { GoogleCalendarConsultation } from '@/contexts/practitioner/application/google-calendar/GoogleCalendarConsultation';
import {
  AutoPublishCalendarMessage,
  CalendarOwnerMessage,
  CompleteGoogleCalendarMessage,
  ReconnectGoogleCalendarMessage,
} from '@/contexts/practitioner/application/google-calendar/GoogleCalendarMessages';
import { renderAgendaCalendarFile } from '@/contexts/practitioner/domain/AgendaCalendarFile';
import { CalendarSessionSlot } from '@/contexts/practitioner/domain/CalendarSessionSlot';
import { GoogleCalendarConnection } from '@/contexts/practitioner/domain/GoogleCalendarConnection';
import type { GoogleCalendarGateway } from '@/contexts/practitioner/domain/GoogleCalendarGateway';
import { CalendarFeedUnavailableError } from '@/contexts/practitioner/domain/errors/CalendarFeedUnavailableError';
import { GoogleCalendarAccessError } from '@/contexts/practitioner/domain/errors/GoogleCalendarAccessError';
import { GoogleCalendarReauthorizationRequiredError } from '@/contexts/practitioner/domain/errors/GoogleCalendarReauthorizationRequiredError';
import type { CalendarFeedRepository } from '@/contexts/practitioner/domain/repositories/CalendarFeedRepository';
import type { GoogleCalendarConnectionRepository } from '@/contexts/practitioner/domain/repositories/GoogleCalendarConnectionRepository';
import { CalendarFeedAddress } from '@/contexts/practitioner/domain/value-objects/CalendarFeedAddress';
import { CalendarTimeWindow } from '@/contexts/practitioner/domain/value-objects/CalendarTimeWindow';
import { DesktopGoogleCalendarClient } from '@/contexts/practitioner/domain/value-objects/DesktopGoogleCalendarClient';
import { GoogleCalendarGrant, GOOGLE_CALENDAR_SCOPES } from '@/contexts/practitioner/domain/value-objects/GoogleCalendarGrant';
import { GoogleCalendarReference } from '@/contexts/practitioner/domain/value-objects/GoogleCalendarReference';
import { InMemoryCalendarSyncJournal } from '@/contexts/practitioner/infrastructure/calendar-feed/InMemoryCalendarSyncJournal';
import { LoopbackGoogleAuthorization } from '@/contexts/practitioner/infrastructure/google-calendar/LoopbackGoogleAuthorization';

const owner = new UUID('11111111-1111-4111-8111-111111111111');
const bookingA = new UUID('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
const bookingB = new UUID('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb');
const utc = (value: string): number => Date.parse(value);
const START = utc('2026-10-05T12:00:00Z');
const client = DesktopGoogleCalendarClient.create('12345678-fixture.apps.googleusercontent.com', 'fixture-client-secret');
const address = CalendarFeedAddress.create(
  'https://calendar.google.com/calendar/ical/persona%40example.test/private-0123456789abcdef0123456789abcdef/basic.ics',
);
const slot = (booking: UUID, start: string, end: string): CalendarSessionSlot =>
  new CalendarSessionSlot(booking, CalendarTimeWindow.create(start, end));
const feed = (...events: Array<[string, string, string]>): string =>
  [
    'BEGIN:VCALENDAR',
    ...events.flatMap(([uid, start, end]) => [
      'BEGIN:VEVENT',
      `UID:${uid}`,
      'SUMMARY:Asunto personal privado',
      `DTSTART:${start}`,
      `DTEND:${end}`,
      'END:VEVENT',
    ]),
    'END:VCALENDAR',
  ].join('\r\n');

function setup(options: { google?: boolean; autoPublish?: boolean; feed?: boolean; expiresIn?: number } = {}) {
  let now = START;
  const grant = (expiresIn = 3_600_000): GoogleCalendarGrant =>
    GoogleCalendarGrant.create('fixture-access', 'fixture-refresh', now + expiresIn, GOOGLE_CALENDAR_SCOPES.join(' '));
  let saved: GoogleCalendarConnection | null = options.google
    ? new GoogleCalendarConnection(
        client,
        grant(options.expiresIn),
        new Email('fixture@example.test'),
        GoogleCalendarReference.create('fixture-calendar'),
      ).withAutoPublish(options.autoPublish ?? false)
    : null;
  let storedAddress: CalendarFeedAddress | null = options.feed ? address : null;
  const connections: GoogleCalendarConnectionRepository = {
    find: vi.fn(async () => saved),
    save: vi.fn(async (_owner, connection) => {
      saved = connection;
    }),
    disconnect: vi.fn(async () => {
      saved = null;
    }),
    ownerIsActive: vi.fn(async () => true),
  };
  const google: GoogleCalendarGateway = {
    exchange: vi.fn(async () => grant()),
    account: vi.fn(async () => new Email('fixture@example.test')),
    createCalendar: vi.fn(async () => GoogleCalendarReference.create('fixture-calendar')),
    refresh: vi.fn(async () => grant()),
    publish: vi.fn(async () => ({ published: 1, removed: 0, unchanged: 0 })),
    busy: vi.fn(async (): Promise<readonly CalendarTimeWindow[]> => []),
  };
  const schedule = { slots: vi.fn(async (): Promise<readonly CalendarSessionSlot[]> => []) };
  const feeds: CalendarFeedRepository = {
    find: vi.fn(async () => storedAddress),
    save: vi.fn(async (_owner, value) => {
      storedAddress = value;
    }),
    remove: vi.fn(async () => {
      storedAddress = null;
    }),
  };
  const reader = { read: vi.fn(async (): Promise<string> => feed()) };
  const journal = new InMemoryCalendarSyncJournal();
  const clock = (): number => now;
  return {
    connections,
    google,
    schedule,
    feeds,
    reader,
    journal,
    saved: () => saved,
    advance: (ms: number) => {
      now += ms;
    },
    sync: new SyncPersonalCalendar(connections, google, schedule, feeds, reader, journal, clock),
    connectFeed: new ConnectCalendarFeed(feeds, reader, journal, clock),
  };
}
const forced = new SyncPersonalCalendarMessage(owner.toString(), true);
const periodic = new SyncPersonalCalendarMessage(owner.toString());

describe('sincronización del calendario personal', () => {
  it('sin nada conectado no contacta a nadie ni guarda nada', async () => {
    const { sync, google, reader, schedule, journal } = setup();
    const report = await sync.execute(forced);
    expect(report).toMatchObject({ source: 'none', googleConnected: false, feedConnected: false, busy: [], conflicts: [] });
    expect(google.busy).not.toHaveBeenCalled();
    expect(reader.read).not.toHaveBeenCalled();
    expect(schedule.slots).not.toHaveBeenCalled();
    expect(journal.last(owner)).toBeNull();
  });

  it('con la dirección iCal avisa de las sesiones futuras que chocan, sin títulos y sin contar las propias', async () => {
    const { sync, reader, schedule, google } = setup({ feed: true });
    schedule.slots.mockResolvedValue([
      slot(bookingA, '2026-10-06T15:00:00Z', '2026-10-06T16:00:00Z'), // choca
      slot(bookingB, '2026-10-07T15:00:00Z', '2026-10-07T16:00:00Z'), // solo coincide con su propia exportación
      slot(new UUID('cccccccc-cccc-4ccc-8ccc-cccccccccccc'), '2026-10-05T09:00:00Z', '2026-10-05T10:00:00Z'), // ya pasó
      slot(new UUID('dddddddd-dddd-4ddd-8ddd-dddddddddddd'), '2026-10-08T16:00:00Z', '2026-10-08T17:00:00Z'), // contigua, no choca
    ]);
    const own = renderAgendaCalendarFile(
      [{ id: 'ei-propia', start: utc('2026-10-07T15:00:00Z'), end: utc('2026-10-07T16:00:00Z') }],
      START,
    )
      .split('\r\n')
      .filter((line) => !/VCALENDAR|^VERSION|^PRODID|^CALSCALE|^METHOD|^X-WR/.test(line))
      .join('\r\n');
    reader.read.mockResolvedValue(
      feed(
        ['p1', '20261006T153000Z', '20261006T170000Z'],
        ['p2', '20261005T090000Z', '20261005T100000Z'],
        ['p3', '20261008T150000Z', '20261008T160000Z'],
      ).replace('END:VCALENDAR', `${own}\r\nEND:VCALENDAR`),
    );
    const report = await sync.execute(forced);
    expect(report.source).toBe('ical');
    expect(report.attention).toBeNull();
    expect(report.conflicts).toEqual([
      { bookingId: bookingA.toString(), start: '2026-10-06T15:00:00.000Z', end: '2026-10-06T16:00:00.000Z' },
    ]);
    // p2 coincide exactamente con una sesión (la persona la anotó en su calendario): no cuenta.
    expect(report.busy.map((period) => period.start)).toEqual(['2026-10-06T15:30:00.000Z', '2026-10-08T15:00:00.000Z']);
    expect(JSON.stringify(report)).not.toMatch(/Asunto|privado/);
    expect(reader.read).toHaveBeenCalledWith(address);
    expect(google.busy).not.toHaveBeenCalled();
    expect(google.publish).not.toHaveBeenCalled();
  });

  it('no avisa de las sesiones que la persona ya anotó en su calendario personal', async () => {
    const { sync, google, schedule } = setup({ google: true });
    schedule.slots.mockResolvedValue([
      slot(bookingA, '2026-10-06T15:00:00Z', '2026-10-06T16:00:00Z'),
      slot(bookingB, '2026-10-06T16:00:00Z', '2026-10-06T17:00:00Z'),
    ]);
    // Google fusiona dos sesiones seguidas anotadas a mano en una sola ocupación.
    vi.mocked(google.busy).mockResolvedValue([CalendarTimeWindow.create('2026-10-06T15:00:00Z', '2026-10-06T17:00:00Z')]);
    const mirrored = await sync.execute(forced);
    expect(mirrored.conflicts).toEqual([]);
    expect(mirrored.busy).toEqual([]);
    // Un cuarto de hora de más ya es otra cosa: se avisa en las dos.
    vi.mocked(google.busy).mockResolvedValue([CalendarTimeWindow.create('2026-10-06T15:00:00Z', '2026-10-06T17:15:00Z')]);
    const extended = await sync.execute(forced);
    expect(extended.conflicts).toHaveLength(2);
    expect(extended.busy).toHaveLength(1);
  });

  it('con Google conectado lee la disponibilidad pero no publica si la persona no lo activó', async () => {
    const { sync, google, schedule } = setup({ google: true });
    schedule.slots.mockResolvedValue([slot(bookingA, '2026-10-06T15:00:00Z', '2026-10-06T16:00:00Z')]);
    vi.mocked(google.busy).mockResolvedValue([CalendarTimeWindow.create('2026-10-06T15:30:00Z', '2026-10-06T16:30:00Z')]);
    const report = await sync.execute(forced);
    expect(report).toMatchObject({ source: 'google', googleConnected: true, autoPublish: false, published: null });
    expect(report.conflicts).toHaveLength(1);
    expect(google.publish).not.toHaveBeenCalled();
  });

  it('con publicación automática solo publica cuando la agenda cambió', async () => {
    const { sync, google, schedule, saved } = setup({ google: true, autoPublish: true });
    schedule.slots.mockResolvedValue([slot(bookingA, '2026-10-06T15:00:00Z', '2026-10-06T16:00:00Z')]);
    const first = await sync.execute(forced);
    expect(first.published).toEqual({ changed: 1, removed: 0 });
    expect(saved()?.publishedFingerprint).not.toBe('');
    expect(saved()?.lastPublishedAt).not.toBeNull();

    const second = await sync.execute(forced);
    expect(second.published).toBeNull();
    expect(google.publish).toHaveBeenCalledTimes(1);

    schedule.slots.mockResolvedValue([slot(bookingA, '2026-10-06T17:00:00Z', '2026-10-06T18:00:00Z')]);
    const third = await sync.execute(forced);
    expect(third.published).toEqual({ changed: 1, removed: 0 });
    expect(google.publish).toHaveBeenCalledTimes(2);
    const [, , slots, window] = vi.mocked(google.publish).mock.calls[1];
    expect(slots).toHaveLength(1);
    expect(window.toPrimitives()).toEqual({ start: '2026-10-04T12:00:00.000Z', end: '2026-12-04T12:00:00.000Z' });
  });

  it('las pasadas periódicas respetan el intervalo mínimo; «Sincronizar ahora» no', async () => {
    const { sync, google, advance } = setup({ google: true });
    const first = await sync.execute(periodic);
    expect(await sync.execute(periodic)).toBe(first);
    expect(google.busy).toHaveBeenCalledTimes(1);
    await sync.execute(forced);
    expect(google.busy).toHaveBeenCalledTimes(2);
    advance(61_000);
    await sync.execute(periodic);
    expect(google.busy).toHaveBeenCalledTimes(3);
  });

  it('renueva el acceso cuando está por caducar y lo guarda', async () => {
    const { sync, google, connections } = setup({ google: true, expiresIn: 30_000 });
    await sync.execute(forced);
    expect(google.refresh).toHaveBeenCalledTimes(1);
    expect(connections.save).toHaveBeenCalledTimes(1);
  });

  it('si Google revocó el permiso pide volver a autorizar y conserva los últimos avisos', async () => {
    const { sync, google, schedule } = setup({ google: true, autoPublish: true });
    schedule.slots.mockResolvedValue([slot(bookingA, '2026-10-06T15:00:00Z', '2026-10-06T16:00:00Z')]);
    vi.mocked(google.busy).mockResolvedValue([CalendarTimeWindow.create('2026-10-06T15:30:00Z', '2026-10-06T16:30:00Z')]);
    expect((await sync.execute(forced)).conflicts).toHaveLength(1);

    vi.mocked(google.busy).mockRejectedValue(new GoogleCalendarReauthorizationRequiredError());
    const report = await sync.execute(forced);
    expect(report.attention).toBe('reauthorize');
    expect(report.message).toContain('Vuelve a autorizar');
    expect(report.conflicts).toHaveLength(1);
    expect(report.busy).toHaveLength(1);
  });

  it('sin internet no falla: lo indica y mantiene lo último conocido', async () => {
    const { sync, reader, schedule, google } = setup({ feed: true });
    schedule.slots.mockResolvedValue([slot(bookingA, '2026-10-06T15:00:00Z', '2026-10-06T16:00:00Z')]);
    reader.read.mockResolvedValue(feed(['p1', '20261006T153000Z', '20261006T170000Z']));
    await sync.execute(forced);
    reader.read.mockRejectedValue(new CalendarFeedUnavailableError());
    const offline = await sync.execute(forced);
    expect(offline.attention).toBe('unreachable');
    expect(offline.message).toContain('No se pudo leer');
    expect(offline.conflicts).toHaveLength(1);

    const cloud = setup({ google: true });
    vi.mocked(cloud.google.busy).mockRejectedValue(new GoogleCalendarAccessError('No se pudo contactar con Google.'));
    expect((await cloud.sync.execute(forced)).attention).toBe('unreachable');
    expect(google.busy).not.toHaveBeenCalled();
  });

  it('usa las dos fuentes si están conectadas y no oculta errores que no son del dominio', async () => {
    const { sync, google, reader, schedule } = setup({ google: true, feed: true });
    schedule.slots.mockResolvedValue([
      slot(bookingA, '2026-10-06T15:00:00Z', '2026-10-06T16:00:00Z'),
      slot(bookingB, '2026-10-07T15:00:00Z', '2026-10-07T16:00:00Z'),
    ]);
    vi.mocked(google.busy).mockResolvedValue([CalendarTimeWindow.create('2026-10-06T15:30:00Z', '2026-10-06T16:30:00Z')]);
    reader.read.mockResolvedValue(feed(['p1', '20261007T150000Z', '20261007T153000Z']));
    const report = await sync.execute(forced);
    expect(report.conflicts.map((conflict) => conflict.bookingId)).toEqual([bookingA.toString(), bookingB.toString()]);
    expect(report).toMatchObject({ source: 'google', googleConnected: true, feedConnected: true });

    reader.read.mockRejectedValue(new TypeError('fallo inesperado'));
    await expect(sync.execute(forced)).rejects.toThrow('fallo inesperado');
  });
});

describe('conectar la dirección iCal', () => {
  it('solo guarda la dirección si se pudo descargar y entender', async () => {
    const { connectFeed, feeds, reader } = setup();
    const message = new ConnectCalendarFeedMessage(owner.toString(), address.toString());
    reader.read.mockResolvedValue('<html>Iniciar sesión</html>');
    await expect(connectFeed.execute(message)).rejects.toThrow('calendario válido');
    reader.read.mockRejectedValue(new CalendarFeedUnavailableError());
    await expect(connectFeed.execute(message)).rejects.toThrow('No se pudo leer');
    expect(feeds.save).not.toHaveBeenCalled();

    reader.read.mockResolvedValue(feed(['p1', '20261006T153000Z', '20261006T170000Z'], ['p2', '20270101T100000Z', '20270101T110000Z']));
    expect(await connectFeed.execute(message)).toEqual({ upcoming: 1, secret: true });
    expect(feeds.save).toHaveBeenCalledTimes(1);
    expect(() => new ConnectCalendarFeedMessage(owner.toString(), 'https://evil.test/basic.ics')).toThrow('dirección secreta');
  });

  it('al conectar o desconectar olvida el último informe para no mostrar avisos viejos', async () => {
    const { connectFeed, sync, journal, feeds } = setup({ feed: true });
    await sync.execute(forced);
    expect(journal.last(owner)).not.toBeNull();
    await connectFeed.disconnect(owner);
    expect(journal.last(owner)).toBeNull();
    expect(feeds.remove).toHaveBeenCalledTimes(1);
    expect((await sync.execute(forced)).source).toBe('none');
  });
});

describe('volver a autorizar y publicación automática', () => {
  function consultation(context: ReturnType<typeof setup>) {
    const flows = new LoopbackGoogleAuthorization();
    return {
      flows,
      useCase: new GoogleCalendarConsultation(context.connections, context.google, context.schedule, flows),
    };
  }
  const origin = 'http://127.0.0.1:49153';

  it('reautoriza en un paso con el cliente guardado y conserva la elección de la persona', async () => {
    const context = setup({ google: true, autoPublish: true });
    const { useCase } = consultation(context);
    const url = new URL(await useCase.reconnect(new ReconnectGoogleCalendarMessage(owner.toString(), origin)));
    expect(url.origin).toBe('https://accounts.google.com');
    expect(url.searchParams.get('client_id')).toBe(client.toPrimitives().client_id);
    expect(url.toString()).not.toContain('fixture-client-secret');
    await useCase.complete(new CompleteGoogleCalendarMessage(url.searchParams.get('state')!, 'fixture-code', origin));
    expect(context.google.createCalendar).not.toHaveBeenCalled();
    expect(context.saved()?.autoPublish).toBe(true);
    expect(context.saved()?.publishedFingerprint).toBe('');
    expect((await useCase.summary(new CalendarOwnerMessage(owner.toString()))).autoPublish).toBe(true);
  });

  it('sin conexión previa no hay nada que reautorizar', async () => {
    const { useCase } = consultation(setup());
    await expect(useCase.reconnect(new ReconnectGoogleCalendarMessage(owner.toString(), origin))).rejects.toThrow(
      'Conecta primero',
    );
    await expect(useCase.setAutoPublish(new AutoPublishCalendarMessage(owner.toString(), false, false))).rejects.toThrow(
      'Conecta primero',
    );
  });

  it('activar la publicación automática exige consentimiento; desactivarla no', async () => {
    const context = setup({ google: true });
    const { useCase } = consultation(context);
    expect(() => new AutoPublishCalendarMessage(owner.toString(), true, false)).toThrow('Confirma');
    await useCase.setAutoPublish(new AutoPublishCalendarMessage(owner.toString(), true, true));
    expect(context.saved()?.autoPublish).toBe(true);
    await useCase.setAutoPublish(new AutoPublishCalendarMessage(owner.toString(), false, false));
    expect(context.saved()?.autoPublish).toBe(false);
  });

  it('una conexión guardada antes de esta versión queda con la publicación automática apagada', () => {
    const legacy = new GoogleCalendarConnection(
      client,
      GoogleCalendarGrant.create('a', 'r', START + 3_600_000, GOOGLE_CALENDAR_SCOPES.join(' ')),
      new Email('fixture@example.test'),
      GoogleCalendarReference.create('fixture-calendar'),
    ).toPrimitives();
    delete legacy.auto_publish;
    delete legacy.published_fingerprint;
    const restored = GoogleCalendarConnection.fromPrimitives(legacy);
    expect(restored.autoPublish).toBe(false);
    expect(restored.publishedFingerprint).toBe('');
    const enabled = GoogleCalendarConnection.fromPrimitives(restored.withAutoPublish(true).markPublished(restored.authorizedAt, 'huella').toPrimitives());
    expect(enabled.autoPublish).toBe(true);
    expect(enabled.publishedFingerprint).toBe('huella');
  });
});
