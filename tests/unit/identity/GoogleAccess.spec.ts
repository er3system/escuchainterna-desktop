import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DatabaseSync } from 'node:sqlite';
import { createRequire } from 'node:module';
import type { DatabaseAdapter, SqlParam } from '@/shared/infrastructure/persistence/DatabaseAdapter';
import { runMigrations } from '@/shared/infrastructure/persistence/migrations';
import { consumeGoogleTicket, readGoogleTicket } from '@/shared/infrastructure/auth/desktopGoogleIdentity';
import { GoogleAccess } from '@/contexts/identity/application/google-access/GoogleAccess';
import { SqliteGoogleIdentityRepository } from '@/contexts/identity/infrastructure/persistence/SqliteGoogleIdentityRepository';
import { SqliteUserAccountRepository } from '@/contexts/identity/infrastructure/persistence/SqliteUserAccountRepository';
import { ScryptPasswordHasher } from '@/contexts/identity/infrastructure/ScryptPasswordHasher';
import { UserAccount } from '@/contexts/identity/domain/UserAccount';
import { GoogleAccountInUseError } from '@/contexts/identity/domain/errors/GoogleAccountInUseError';
import { IncorrectPasswordError } from '@/contexts/identity/domain/errors/IncorrectPasswordError';

const { signGoogleIdentity } = createRequire(import.meta.url)('../../../desktop/google-identity.cjs') as {
  signGoogleIdentity(identity: { subject: string; email: string }, origin: string, secret: string): string;
};
const origin = 'http://127.0.0.1:51234';
const secret = 'synthetic-desktop-secret-only-for-tests';
const ana = { subject: 'google-ana', email: 'ana@example.test' };

describe('respuesta de Google firmada por el programa', () => {
  beforeEach(() => {
    vi.stubEnv('ESCUCHAINTERNA_DESKTOP', '1');
    vi.stubEnv('APP_URL', origin);
    vi.stubEnv('SESSION_SECRET', secret);
  });
  afterEach(() => { vi.unstubAllEnvs(); vi.useRealTimers(); });

  it('lee la que firmó el programa y no la admite después de usarla', () => {
    const ticket = signGoogleIdentity(ana, origin, secret);
    const identity = readGoogleTicket(ticket);
    expect(identity).toMatchObject(ana);
    expect(readGoogleTicket(ticket)).not.toBeNull();
    consumeGoogleTicket(identity!);
    expect(readGoogleTicket(ticket)).toBeNull();
  });

  it('rechaza las alteradas, de otro origen, vencidas o fuera del programa', () => {
    const ticket = signGoogleIdentity(ana, origin, secret);
    const [encoded, signature] = ticket.split('.');
    const forged = Buffer.from(JSON.stringify({ ...JSON.parse(Buffer.from(encoded!, 'base64url').toString()), subject: 'otra' })).toString('base64url');
    for (const value of [null, '', 'x', `${forged}.${signature}`, `${ticket}.x`, signGoogleIdentity(ana, origin, 'otro'), signGoogleIdentity(ana, 'http://127.0.0.1:1', secret)]) expect(readGoogleTicket(value)).toBeNull();
    vi.useFakeTimers({ now: Date.now() + 16 * 60_000 });
    expect(readGoogleTicket(ticket)).toBeNull();
    vi.useRealTimers();
    vi.stubEnv('ESCUCHAINTERNA_DESKTOP', '0');
    expect(readGoogleTicket(ticket)).toBeNull();
  });
});

describe('entrar con Google', () => {
  let database: DatabaseSync;
  let accounts: SqliteUserAccountRepository;
  let access: GoogleAccess;
  const hasher = new ScryptPasswordHasher();

  beforeEach(async () => {
    database = new DatabaseSync(':memory:');
    runMigrations(database);
    const adapter = {
      queryRow: async (sql: string, params: SqlParam[] = []) => database.prepare(sql).get(...params) ?? null,
      query: async (sql: string, params: SqlParam[] = []) => database.prepare(sql).all(...params),
      execute: async (sql: string, params: SqlParam[] = []) => { database.prepare(sql).run(...params); },
    } as unknown as DatabaseAdapter;
    accounts = new SqliteUserAccountRepository(adapter);
    access = new GoogleAccess(accounts, new SqliteGoogleIdentityRepository(adapter), hasher);
    await accounts.save(UserAccount.registerPublic('u-ana', ana.email, hasher.hash('ClaveSegura2026')));
    await accounts.save(UserAccount.registerPublic('u-luz', 'luz@example.test', hasher.hash('OtraClave2026')));
  });
  afterEach(() => database.close());

  it('que el correo coincida no abre la cuenta hasta confirmar la contraseña', async () => {
    expect(await access.arrive(ana)).toEqual({ step: 'vincular' });
    expect(await access.arrive({ subject: 'nueva', email: 'nueva@example.test' })).toEqual({ step: 'crear' });
    await expect(access.linkConfirmed('u-ana', 'incorrecta', ana)).rejects.toBeInstanceOf(IncorrectPasswordError);
    expect(await access.arrive(ana)).toEqual({ step: 'vincular' });
    await access.linkConfirmed('u-ana', 'ClaveSegura2026', ana);
    expect(await access.arrive(ana)).toEqual({ step: 'entrar', userId: 'u-ana', email: ana.email });
  });

  it('reconoce a la persona aunque cambie su correo de Google, y no a otra con ese correo', async () => {
    await access.link('u-ana', ana);
    expect(await access.arrive({ ...ana, email: 'ana.nueva@example.test' })).toMatchObject({ step: 'entrar', userId: 'u-ana' });
    expect(await access.arrive({ subject: 'otra-persona', email: ana.email })).toEqual({ step: 'vincular' });
  });

  it('una cuenta de Google abre una sola cuenta local', async () => {
    await access.link('u-ana', ana);
    await expect(access.link('u-luz', ana)).rejects.toBeInstanceOf(GoogleAccountInUseError);
    await access.link('u-ana', { subject: 'google-ana-2', email: 'ana2@example.test' });
    expect(await access.linked('u-ana')).toEqual({ subject: 'google-ana-2', email: 'ana2@example.test' });
    await access.link('u-luz', ana);
    expect(await access.arrive(ana)).toMatchObject({ userId: 'u-luz' });
  });

  it('quitar Google exige la contraseña, y la contraseña sigue sirviendo', async () => {
    await access.link('u-ana', ana);
    await expect(access.unlinkConfirmed('u-ana', 'incorrecta')).rejects.toBeInstanceOf(IncorrectPasswordError);
    await access.unlinkConfirmed('u-ana', 'ClaveSegura2026');
    expect(await access.linked('u-ana')).toBeNull();
    expect(hasher.verify('ClaveSegura2026', (await accounts.findById('u-ana'))!.storedPasswordHash())).toBe(true);
  });
});
