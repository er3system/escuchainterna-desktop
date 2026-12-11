import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { UUID } from '@haskou/value-objects';
import { PersonalProviderCredentials } from '@/contexts/practitioner/domain/value-objects/PersonalProviderCredentials';

/**
 * Programa de PC (docs/desktop-simple.md, principio 2): sin una clave personal de IA no hay modelo
 * que responda, así que lo que se presenta como «IA» (el briefing antes de la sesión) no se ofrece.
 */

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'escuchainterna-pc-ia-'));
const owner = UUID.generate();
const previous = { edition: process.env.ESCUCHAINTERNA_DESKTOP, key: process.env.DATA_ENCRYPTION_KEY };

let getDb: typeof import('@/shared/infrastructure/persistence/SqliteConnection')['getDb'];
let setAiCloudEnabled: typeof import('@/shared/infrastructure/ai-billing/aiCloudGate')['setAiCloudEnabled'];
let aiUnavailableLocally: typeof import('@/shared/infrastructure/config/desktopEdition')['aiUnavailableLocally'];
let providers: import('@/contexts/practitioner/infrastructure/persistence/SqlitePersonalProviderRepository').SqlitePersonalProviderRepository;

beforeAll(async () => {
  process.env.DATABASE_PATH = path.join(tempDir, 'test.db');
  process.env.CIE11_DATASET_PATH = path.join(tempDir, 'no-existe.json');
  process.env.DATA_ENCRYPTION_KEY = 'clave-ficticia-de-prueba-0123456789abcdef';
  delete (globalThis as { __escuchainternaDb?: unknown }).__escuchainternaDb;
  delete (globalThis as { __escuchainternaIntegrationKeys?: unknown }).__escuchainternaIntegrationKeys;

  ({ getDb } = await import('@/shared/infrastructure/persistence/SqliteConnection'));
  ({ setAiCloudEnabled } = await import('@/shared/infrastructure/ai-billing/aiCloudGate'));
  ({ aiUnavailableLocally } = await import('@/shared/infrastructure/config/desktopEdition'));
  const { SqlitePersonalProviderRepository } = await import('@/contexts/practitioner/infrastructure/persistence/SqlitePersonalProviderRepository');
  getDb(); // corre las migraciones
  providers = new SqlitePersonalProviderRepository();
});

afterEach(async () => {
  await providers.disconnect(owner, 'anthropic');
  await setAiCloudEnabled(true);
  delete process.env.ESCUCHAINTERNA_DESKTOP;
});

afterAll(() => {
  try {
    getDb().close();
  } catch {
    // ya cerrada
  }
  delete (globalThis as { __escuchainternaDb?: unknown }).__escuchainternaDb;
  delete (globalThis as { __escuchainternaIntegrationKeys?: unknown }).__escuchainternaIntegrationKeys;
  if (previous.edition === undefined) delete process.env.ESCUCHAINTERNA_DESKTOP;
  else process.env.ESCUCHAINTERNA_DESKTOP = previous.edition;
  if (previous.key === undefined) delete process.env.DATA_ENCRYPTION_KEY;
  else process.env.DATA_ENCRYPTION_KEY = previous.key;
  fs.rmSync(tempDir, { recursive: true, force: true });
});

const connect = () => providers.save(owner, PersonalProviderCredentials.create('anthropic', 'sk-ant-ficticia_123456789', 'modelo-de-prueba', '', true));

describe('IA en el programa de PC', () => {
  it('no se ofrece mientras no haya una clave personal', async () => {
    process.env.ESCUCHAINTERNA_DESKTOP = '1';
    expect(await aiUnavailableLocally(owner.toString())).toBe(true);
  });

  it('se ofrece al conectar una clave personal y deja de ofrecerse al quitarla', async () => {
    process.env.ESCUCHAINTERNA_DESKTOP = '1';
    await connect();
    expect(await aiUnavailableLocally(owner.toString())).toBe(false);
    // La clave es de quien la conectó: otra cuenta de la misma instalación sigue sin IA.
    expect(await aiUnavailableLocally(UUID.generate().toString())).toBe(true);
    await providers.disconnect(owner, 'anthropic');
    expect(await aiUnavailableLocally(owner.toString())).toBe(true);
  });

  it('respeta el corte global de la IA en nube aunque haya clave', async () => {
    process.env.ESCUCHAINTERNA_DESKTOP = '1';
    await connect();
    await setAiCloudEnabled(false);
    expect(await aiUnavailableLocally(owner.toString())).toBe(true);
  });

  it('no cambia nada en la edición web', async () => {
    expect(await aiUnavailableLocally(owner.toString())).toBe(false);
  });
});
