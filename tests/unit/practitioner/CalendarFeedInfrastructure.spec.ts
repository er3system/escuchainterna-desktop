import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DatabaseSync } from 'node:sqlite';
import { UUID } from '@haskou/value-objects';
import { CalendarFeedUnavailableError } from '@/contexts/practitioner/domain/errors/CalendarFeedUnavailableError';
import { CalendarFeedAddress } from '@/contexts/practitioner/domain/value-objects/CalendarFeedAddress';
import { HttpCalendarFeedReader } from '@/contexts/practitioner/infrastructure/calendar-feed/HttpCalendarFeedReader';
import { InMemoryCalendarSyncJournal } from '@/contexts/practitioner/infrastructure/calendar-feed/InMemoryCalendarSyncJournal';
import {
  CALENDAR_FEED_PROVIDER,
  SqliteCalendarFeedRepository,
} from '@/contexts/practitioner/infrastructure/persistence/SqliteCalendarFeedRepository';
import type { CalendarSyncReport } from '@/contexts/practitioner/domain/CalendarSyncReport';
import type { DatabaseAdapter, SqlParam } from '@/shared/infrastructure/persistence/DatabaseAdapter';

class MemoryDatabase implements DatabaseAdapter {
  public constructor(public readonly sqlite: DatabaseSync) {}
  public async query<Row>(sql: string, params: SqlParam[] = []): Promise<Row[]> {
    return this.sqlite.prepare(sql).all(...params) as Row[];
  }
  public async queryRow<Row>(sql: string, params: SqlParam[] = []): Promise<Row | null> {
    return (this.sqlite.prepare(sql).get(...params) as Row) ?? null;
  }
  public async execute(sql: string, params: SqlParam[] = []): Promise<void> {
    this.sqlite.prepare(sql).run(...params);
  }
  public async transaction<T>(action: () => Promise<T> | T): Promise<T> {
    this.sqlite.exec('BEGIN');
    try {
      const result = await action();
      this.sqlite.exec('COMMIT');
      return result;
    } catch (error) {
      this.sqlite.exec('ROLLBACK');
      throw error;
    }
  }
  public afterCommit(action: () => void): void {
    action();
  }
}

const owner = new UUID('11111111-1111-4111-8111-111111111111');
const other = new UUID('22222222-2222-4222-8222-222222222222');
const token = '0123456789abcdef0123456789abcdef';
const address = CalendarFeedAddress.create(
  `https://calendar.google.com/calendar/ical/persona%40example.test/private-${token}/basic.ics`,
);
const otherAddress = CalendarFeedAddress.create(
  'https://calendar.google.com/calendar/ical/otra%40example.test/private-fedcba9876543210fedcba9876543210/basic.ics',
);

describe('descarga del calendario personal', () => {
  const calendar = 'BEGIN:VCALENDAR\r\nEND:VCALENDAR\r\n';

  it('pide solo la dirección de Google, sin redirecciones, caché ni credenciales', async () => {
    const send = vi.fn<typeof fetch>().mockResolvedValue(new Response(calendar, { status: 200 }));
    expect(await new HttpCalendarFeedReader(send).read(address)).toBe(calendar);
    expect(send).toHaveBeenCalledTimes(1);
    const [url, init] = send.mock.calls[0];
    expect(url).toBe(address.toString());
    expect(init).toMatchObject({ method: 'GET', redirect: 'error', cache: 'no-store', credentials: 'omit' });
    expect(init?.signal).toBeInstanceOf(AbortSignal);
  });

  it('ningún fallo revela la dirección secreta', async () => {
    const send = vi.fn<typeof fetch>();
    const reader = new HttpCalendarFeedReader(send);
    const failures: unknown[] = [];
    const attempt = async (): Promise<void> => {
      try {
        await reader.read(address);
        failures.push(null);
      } catch (error) {
        failures.push(error);
      }
    };
    send.mockRejectedValueOnce(new Error(`fetch failed ${address.toString()}`));
    await attempt();
    send.mockResolvedValueOnce(new Response('no', { status: 404 }));
    await attempt();
    send.mockResolvedValueOnce(new Response('no', { status: 500 }));
    await attempt();
    send.mockResolvedValueOnce(new Response('x', { status: 200, headers: { 'content-length': String(6 * 1024 * 1024) } }));
    await attempt();
    send.mockResolvedValueOnce(new Response('x'.repeat(5 * 1024 * 1024 + 1), { status: 200 }));
    await attempt();
    expect(failures).toHaveLength(5);
    for (const failure of failures) {
      expect(failure).toBeInstanceOf(CalendarFeedUnavailableError);
      expect(String((failure as Error).message)).not.toContain(token);
      expect(String((failure as Error).message)).not.toContain('persona');
    }
    expect((failures[1] as Error).message).toContain('ya no reconoce');
    expect((failures[3] as Error).message).toContain('demasiado grande');
  });
});

describe('dirección iCal guardada por profesional', () => {
  let sqlite: DatabaseSync;
  let db: MemoryDatabase;
  const keys = globalThis as { __escuchainternaIntegrationKeys?: unknown };

  beforeEach(() => {
    sqlite = new DatabaseSync(':memory:');
    db = new MemoryDatabase(sqlite);
    sqlite.exec(
      'CREATE TABLE integration_connections (id TEXT PRIMARY KEY, provider TEXT, owner_user_id TEXT, status TEXT, config_json TEXT, connected_at TEXT, UNIQUE(provider, owner_user_id));',
    );
    process.env.DATA_ENCRYPTION_KEY = 'calendar-feed-fixture-encryption-key-1234567890';
    delete keys.__escuchainternaIntegrationKeys;
  });
  afterEach(() => {
    sqlite.close();
    delete process.env.DATA_ENCRYPTION_KEY;
    delete keys.__escuchainternaIntegrationKeys;
  });

  it('se guarda cifrada, aislada por dueño y sin tocar la conexión OAuth', async () => {
    sqlite
      .prepare('INSERT INTO integration_connections VALUES (?, ?, ?, ?, ?, ?)')
      .run('fila-oauth', 'google_calendar', owner.toString(), 'conectado', '{}', null);
    const repository = new SqliteCalendarFeedRepository(db);
    expect(await repository.find(owner)).toBeNull();
    await repository.save(owner, address);
    await repository.save(other, otherAddress);
    await repository.save(owner, address); // guardar de nuevo actualiza, no duplica

    const rows = sqlite
      .prepare('SELECT provider, status, config_json FROM integration_connections WHERE owner_user_id = ? ORDER BY provider')
      .all(owner.toString()) as Array<{ provider: string; status: string; config_json: string }>;
    expect(rows.map((row) => row.provider)).toEqual(['google_calendar', CALENDAR_FEED_PROVIDER]);
    expect(rows[0].config_json).toBe('{}');
    expect(rows[1].config_json).toMatch(/^enc:cfg:v1:/);
    expect(rows[1].config_json).not.toContain(token);
    expect(rows[1].config_json).not.toContain('calendar.google.com');

    expect((await repository.find(owner))?.toString()).toBe(address.toString());
    expect((await repository.find(other))?.toString()).toBe(otherAddress.toString());

    await repository.remove(owner);
    expect(await repository.find(owner)).toBeNull();
    expect(await repository.find(other)).not.toBeNull();
    const removed = sqlite
      .prepare('SELECT status, config_json FROM integration_connections WHERE owner_user_id = ? AND provider = ?')
      .get(owner.toString(), CALENDAR_FEED_PROVIDER) as { status: string; config_json: string };
    expect(removed).toEqual({ status: 'desconectado', config_json: '{}' });
  });

  it('una fila alterada o copiada de otra persona no cuenta como conexión', async () => {
    const repository = new SqliteCalendarFeedRepository(db);
    await repository.save(owner, address);
    await repository.save(other, otherAddress);
    sqlite
      .prepare(
        'UPDATE integration_connections SET config_json = (SELECT config_json FROM integration_connections WHERE owner_user_id = ?) WHERE owner_user_id = ?',
      )
      .run(other.toString(), owner.toString());
    expect(await repository.find(owner)).toBeNull();
    sqlite
      .prepare('UPDATE integration_connections SET config_json = ? WHERE owner_user_id = ?')
      .run(JSON.stringify({ feed_address: 'https://evil.test/basic.ics' }), owner.toString());
    expect(await repository.find(owner)).toBeNull();
  });
});

describe('diario de sincronización en memoria', () => {
  const report = (syncedAt: string): CalendarSyncReport => ({
    source: 'ical',
    syncedAt,
    googleConnected: false,
    feedConnected: true,
    autoPublish: false,
    published: null,
    busy: [],
    conflicts: [],
    attention: null,
    message: '',
  });

  it('guarda el último informe por dueño y lo olvida a petición', () => {
    const journal = new InMemoryCalendarSyncJournal();
    expect(journal.last(owner)).toBeNull();
    journal.record(owner, report('2026-10-05T12:00:00.000Z'));
    journal.record(owner, report('2026-10-05T12:10:00.000Z'));
    journal.record(other, report('2026-10-05T12:05:00.000Z'));
    expect(journal.last(owner)?.syncedAt).toBe('2026-10-05T12:10:00.000Z');
    journal.forget(owner);
    expect(journal.last(owner)).toBeNull();
    expect(journal.last(other)).not.toBeNull();
  });
});
