import { DatabaseSync } from 'node:sqlite';
import { UUID } from '@haskou/value-objects';
import { describe, expect, it } from 'vitest';
import { CloseWelcomeWalkthrough } from '@/contexts/practitioner/application/welcome-walkthrough/CloseWelcomeWalkthrough';
import { OfferWelcomeWalkthrough } from '@/contexts/practitioner/application/welcome-walkthrough/OfferWelcomeWalkthrough';
import { CloseWalkthroughMessage, WalkthroughVisitMessage } from '@/contexts/practitioner/application/welcome-walkthrough/WelcomeWalkthroughMessages';
import { InvalidWalkthroughOutcomeError } from '@/contexts/practitioner/domain/errors/InvalidWalkthroughOutcomeError';
import type { WelcomeWalkthroughRepository } from '@/contexts/practitioner/domain/repositories/WelcomeWalkthroughRepository';
import { WalkthroughOutcome } from '@/contexts/practitioner/domain/value-objects/WalkthroughOutcome';
import { WelcomeWalkthrough, type WalkthroughAudience } from '@/contexts/practitioner/domain/WelcomeWalkthrough';
import { SqliteWelcomeWalkthroughRepository } from '@/contexts/practitioner/infrastructure/persistence/SqliteWelcomeWalkthroughRepository';
import type { DatabaseAdapter, SqlParam } from '@/shared/infrastructure/persistence/DatabaseAdapter';
import {
  WALKTHROUGH_STEPS,
  backupState,
  driveState,
  parseWalkthroughStep,
  pathAfterWalkthrough,
  proposedBackupFolder,
  savedCopyDate,
  stepAfter,
  stepBefore,
} from '@/app/bienvenida/walkthroughSteps';

const USER = '0d6a4b0e-6f1c-4d2e-9a55-3f1c2b7a9e01';
const OTHER = '7b1f3c52-8a44-4f0b-b6d3-5a2e9c1d4f02';
const NEW_INSTALLATION: WalkthroughAudience = { desktopEdition: true, ownsConsultation: true, consultationConfigured: false };

class MemoryWalkthroughs implements WelcomeWalkthroughRepository {
  public reads = 0;
  private readonly saved = new Map<string, WelcomeWalkthrough>();

  public async find(user: UUID): Promise<WelcomeWalkthrough> {
    this.reads += 1;
    return this.saved.get(user.toString()) ?? WelcomeWalkthrough.notOffered();
  }

  public async save(user: UUID, walkthrough: WelcomeWalkthrough): Promise<void> {
    this.saved.set(user.toString(), walkthrough);
  }
}

/** La tabla real de preferencias (migración v14) sobre una base en memoria. */
function preferencesDatabase(): { adapter: DatabaseAdapter; db: DatabaseSync } {
  const db = new DatabaseSync(':memory:');
  db.exec(`CREATE TABLE user_preferences (
    owner_user_id TEXT NOT NULL, key TEXT NOT NULL, value TEXT NOT NULL DEFAULT '', updated_at TEXT NOT NULL,
    PRIMARY KEY (owner_user_id, key))`);
  const adapter = {
    queryRow: async <Row>(sql: string, params: SqlParam[] = []) => (db.prepare(sql).get(...params) as Row | undefined) ?? null,
    execute: async (sql: string, params: SqlParam[] = []) => { db.prepare(sql).run(...params); },
  } as unknown as DatabaseAdapter;
  return { adapter, db };
}

describe('Cuándo se abre solo el recorrido de bienvenida', () => {
  it('se ofrece a quien estrena su consulta en el programa de PC', () => {
    expect(WelcomeWalkthrough.notOffered().opensOnItsOwnFor(NEW_INSTALLATION)).toBe(true);
  });

  it('no aparece a quien ya tiene su consulta configurada', () => {
    expect(WelcomeWalkthrough.notOffered().opensOnItsOwnFor({ ...NEW_INSTALLATION, consultationConfigured: true })).toBe(false);
  });

  it('no aparece en la web ni a recepción, asistente o supervisión', () => {
    expect(WelcomeWalkthrough.notOffered().opensOnItsOwnFor({ ...NEW_INSTALLATION, desktopEdition: false })).toBe(false);
    expect(WelcomeWalkthrough.notOffered().opensOnItsOwnFor({ ...NEW_INSTALLATION, ownsConsultation: false })).toBe(false);
  });

  it('no vuelve a ofrecerse después de terminarlo o saltarlo', () => {
    for (const outcome of [WalkthroughOutcome.completed(), WalkthroughOutcome.skipped()]) {
      expect(WelcomeWalkthrough.notOffered().close(outcome).opensOnItsOwnFor(NEW_INSTALLATION)).toBe(false);
      expect(WelcomeWalkthrough.closedWith(outcome).toPrimitives()).toBe(outcome.toPrimitives());
    }
    expect(WelcomeWalkthrough.notOffered().toPrimitives()).toBeNull();
  });

  it('solo reconoce los dos desenlaces que existen', () => {
    expect(WalkthroughOutcome.create('completado').wasSkipped()).toBe(false);
    expect(WalkthroughOutcome.create('omitido').wasSkipped()).toBe(true);
    expect(() => WalkthroughOutcome.create('pendiente')).toThrow(InvalidWalkthroughOutcomeError);
    expect(() => new CloseWalkthroughMessage(USER, 'otra cosa')).toThrow(InvalidWalkthroughOutcomeError);
  });
});

describe('Casos de uso del recorrido', () => {
  it('ofrece el recorrido una sola vez por cuenta', async () => {
    const walkthroughs = new MemoryWalkthroughs();
    const offer = new OfferWelcomeWalkthrough(walkthroughs);
    const close = new CloseWelcomeWalkthrough(walkthroughs);
    expect(await offer.opensOnItsOwn(new WalkthroughVisitMessage(USER, NEW_INSTALLATION))).toBe(true);
    await close.close(new CloseWalkthroughMessage(USER, 'omitido'));
    expect(await offer.opensOnItsOwn(new WalkthroughVisitMessage(USER, NEW_INSTALLATION))).toBe(false);
    // Otra cuenta de la misma instalación decide por su lado.
    expect(await offer.opensOnItsOwn(new WalkthroughVisitMessage(OTHER, NEW_INSTALLATION))).toBe(true);
  });

  it('en la edición web ni siquiera consulta la base', async () => {
    const walkthroughs = new MemoryWalkthroughs();
    const offer = new OfferWelcomeWalkthrough(walkthroughs);
    expect(await offer.opensOnItsOwn(new WalkthroughVisitMessage(USER, { ...NEW_INSTALLATION, desktopEdition: false }))).toBe(false);
    expect(walkthroughs.reads).toBe(0);
  });

  it('terminarlo después de haberlo saltado deja constancia de que se completó', async () => {
    const walkthroughs = new MemoryWalkthroughs();
    const close = new CloseWelcomeWalkthrough(walkthroughs);
    await close.close(new CloseWalkthroughMessage(USER, 'omitido'));
    await close.close(new CloseWalkthroughMessage(USER, 'completado'));
    expect((await walkthroughs.find(new UUID(USER))).toPrimitives()).toBe('completado');
  });
});

describe('Constancia del recorrido en la base local', () => {
  it('guarda y recupera el desenlace por cuenta, sin tocar otras preferencias', async () => {
    const { adapter, db } = preferencesDatabase();
    db.prepare('INSERT INTO user_preferences (owner_user_id, key, value, updated_at) VALUES (?, ?, ?, ?)').run(USER, 'otra_preferencia', 'se conserva', '2026-01-01T00:00:00.000Z');
    const repository = new SqliteWelcomeWalkthroughRepository(adapter);
    expect((await repository.find(new UUID(USER))).toPrimitives()).toBeNull();

    await repository.save(new UUID(USER), WelcomeWalkthrough.closedWith(WalkthroughOutcome.skipped()));
    expect((await repository.find(new UUID(USER))).toPrimitives()).toBe('omitido');
    await repository.save(new UUID(USER), WelcomeWalkthrough.closedWith(WalkthroughOutcome.completed()));
    expect((await repository.find(new UUID(USER))).toPrimitives()).toBe('completado');

    expect((await repository.find(new UUID(OTHER))).toPrimitives()).toBeNull();
    const rows = db.prepare('SELECT key, value FROM user_preferences WHERE owner_user_id = ? ORDER BY key').all(USER);
    expect(rows.map((row) => `${row.key}=${row.value}`)).toEqual(['desktop_walkthrough=completado', 'otra_preferencia=se conserva']);
    db.close();
  });

  it('un valor ilegible cuenta como cerrado: nunca se impone el recorrido a quien ya trabaja', async () => {
    const { adapter, db } = preferencesDatabase();
    db.prepare('INSERT INTO user_preferences (owner_user_id, key, value, updated_at) VALUES (?, ?, ?, ?)').run(USER, 'desktop_walkthrough', '???', '2026-01-01T00:00:00.000Z');
    const walkthrough = await new SqliteWelcomeWalkthroughRepository(adapter).find(new UUID(USER));
    expect(walkthrough.opensOnItsOwnFor(NEW_INSTALLATION)).toBe(false);
    db.close();
  });

  it('volver a «nunca ofrecido» borra la constancia', async () => {
    const { adapter, db } = preferencesDatabase();
    const repository = new SqliteWelcomeWalkthroughRepository(adapter);
    await repository.save(new UUID(USER), WelcomeWalkthrough.closedWith(WalkthroughOutcome.completed()));
    await repository.save(new UUID(USER), WelcomeWalkthrough.notOffered());
    expect(db.prepare('SELECT COUNT(*) AS total FROM user_preferences').get()?.total).toBe(0);
    db.close();
  });
});

describe('Pasos del recorrido', () => {
  it('va del idioma al cierre sin salirse de los extremos', () => {
    expect([...WALKTHROUGH_STEPS]).toEqual(['idioma', 'motivo', 'drive', 'carpeta', 'copia', 'cierre']);
    expect(stepAfter('idioma')).toBe('motivo');
    expect(stepAfter('copia')).toBe('cierre');
    expect(stepAfter('cierre')).toBe('cierre');
    expect(stepBefore('idioma')).toBe('idioma');
    expect(stepBefore('carpeta')).toBe('drive');
    expect(parseWalkthroughStep('copia')).toBe('copia');
    for (const value of ['otro', '', null, undefined]) expect(parseWalkthroughStep(value)).toBeNull();
  });

  it('distingue si Google Drive está en esta PC', () => {
    expect(driveState(null)).toBe('comprobando');
    expect(driveState([])).toBe('no-encontrado');
    expect(driveState(['G:\\Mi unidad'])).toBe('encontrado');
    expect(driveState(['G:\\Mi unidad', 'H:\\My Drive'])).toBe('varias-cuentas');
  });

  it('solo propone crear la carpeta cuando hay una única Mi unidad', () => {
    expect(proposedBackupFolder(['G:\\Mi unidad'])).toBe('G:\\Mi unidad\\EscuchaInterna');
    expect(proposedBackupFolder(['G:\\My Drive\\'])).toBe('G:\\My Drive\\EscuchaInterna');
    expect(proposedBackupFolder([])).toBeNull();
    expect(proposedBackupFolder(['G:\\Mi unidad', 'H:\\My Drive'])).toBeNull();
    expect(proposedBackupFolder(null)).toBeNull();
  });

  it('solo da la copia por guardada cuando la carpeta tiene la de esta PC', () => {
    const base = { conflict: false, pending: false, revisions: [] };
    expect(backupState(null)).toBe('sin-carpeta');
    expect(backupState({ ...base, connected: false })).toBe('sin-carpeta');
    expect(backupState({ ...base, connected: true, folder: 'G:\\Mi unidad\\EscuchaInterna', base: null })).toBe('sin-copia');
    expect(backupState({ ...base, connected: true, pending: true, base: null })).toBe('copia-de-otra-pc');
    expect(backupState({ ...base, connected: true, conflict: true, base: 'a' })).toBe('copia-de-otra-pc');
    const saved = { ...base, connected: true, base: 'a', revisions: [{ id: 'a', createdAt: '2026-11-26T15:04:00.000Z', thisDevice: true }] };
    expect(backupState(saved)).toBe('copia-guardada');
    expect(savedCopyDate(saved)).toBe('2026-11-26T15:04:00.000Z');
    expect(savedCopyDate({ ...saved, base: 'otra' })).toBeNull();
    expect(savedCopyDate(null)).toBeNull();
  });

  it('al cerrar lleva a completar los datos o directo a la consulta', () => {
    expect(pathAfterWalkthrough(false)).toBe('/onboarding');
    expect(pathAfterWalkthrough(true)).toBe('/inicio');
  });
});
