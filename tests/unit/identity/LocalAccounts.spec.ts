import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { randomUUID } from 'node:crypto';

/**
 * El programa de PC avisa en el acceso cuando la instalación no tiene cuentas
 * (p. ej. tras instalar en una PC nueva o si la consulta está en otra carpeta),
 * en lugar de un «correo o contraseña incorrectos» que hace creer que se perdió.
 */

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'escuchainterna-cuentas-'));
const previous = {
  DATABASE_PATH: process.env.DATABASE_PATH,
  CIE11_DATASET_PATH: process.env.CIE11_DATASET_PATH,
  ESCUCHAINTERNA_DESKTOP: process.env.ESCUCHAINTERNA_DESKTOP,
};

let getDb: typeof import('@/shared/infrastructure/persistence/SqliteConnection')['getDb'];
let installationHasAccounts: typeof import('@/shared/infrastructure/auth/localAccounts')['installationHasAccounts'];

beforeAll(async () => {
  process.env.DATABASE_PATH = path.join(tempDir, 'test.db');
  process.env.CIE11_DATASET_PATH = path.join(tempDir, 'no-existe.json');
  // Como el programa de PC: la base nace sin cuentas de demostración.
  process.env.ESCUCHAINTERNA_DESKTOP = '1';
  delete (globalThis as { __escuchainternaDb?: unknown }).__escuchainternaDb;
  ({ getDb } = await import('@/shared/infrastructure/persistence/SqliteConnection'));
  ({ installationHasAccounts } = await import('@/shared/infrastructure/auth/localAccounts'));
});

afterAll(() => {
  try {
    getDb().close();
  } catch {
    /* ya cerrada */
  }
  delete (globalThis as { __escuchainternaDb?: unknown }).__escuchainternaDb;
  for (const [key, value] of Object.entries(previous)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  fs.rmSync(tempDir, { recursive: true, force: true });
});

describe('cuentas de la instalación local', () => {
  it('una instalación recién creada del programa no tiene cuentas', async () => {
    expect(getDb().prepare('SELECT COUNT(*) AS total FROM users').get()).toEqual({ total: 0 });
    expect(await installationHasAccounts()).toBe(false);
  });

  it('deja de estar vacía en cuanto existe una cuenta, aunque esté suspendida', async () => {
    getDb()
      .prepare(
        `INSERT INTO users (id, email, password_hash, role, status, created_at)
         VALUES (?, ?, 'hash', 'psychologist', 'suspendido', ?)`,
      )
      .run(randomUUID(), 'unica@spec.test', new Date().toISOString());
    expect(await installationHasAccounts()).toBe(true);
  });
});
