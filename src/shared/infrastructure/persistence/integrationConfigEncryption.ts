import type { DatabaseSync } from 'node:sqlite';
import {
  decryptIntegrationConfig,
  encryptIntegrationConfig,
  integrationConfigKeyId,
  isEncryptedIntegrationConfig,
  type IntegrationConfigContext,
} from '../crypto/IntegrationConfigEncryption';
import type { DatabaseAdapter } from './DatabaseAdapter';

const MARKER_KEY = 'integration_config_encryption';
const CURRENT_VERSION = 1;

interface IntegrationConfigRow {
  id: string;
  provider: string;
  owner_user_id: string;
  config_json: string;
}

function contextOf(row: IntegrationConfigRow): IntegrationConfigContext {
  return { id: row.id, provider: row.provider, ownerUserId: row.owner_user_id };
}

function encryptedReplacement(row: IntegrationConfigRow): string | null {
  const context = contextOf(row);
  const config = decryptIntegrationConfig(row.config_json, context);
  if (Object.keys(config).length === 0) return row.config_json === '{}' ? null : '{}';
  if (isEncryptedIntegrationConfig(row.config_json)) return null;
  return encryptIntegrationConfig(config, context);
}

function activeKeyId(): string {
  return process.env.INTEGRATION_ENCRYPTION_ACTIVE_KEY_ID?.trim() || 'data-v1';
}

/**
 * La marca guardada sigue valiendo si este pase no cifró nada nuevo. Reescribirla en cada
 * arranque cambiaba la huella de la consulta y la sincronización veía cambios inexistentes.
 */
function markerIsCurrent(stored: string | undefined, encrypted: number): boolean {
  if (encrypted > 0 || !stored) return false;
  try {
    const current = JSON.parse(stored) as { version?: unknown; activeKeyId?: unknown };
    return current.version === CURRENT_VERSION && current.activeKeyId === activeKeyId();
  } catch {
    return false;
  }
}

function marker(rows: number): string {
  return JSON.stringify({
    version: CURRENT_VERSION,
    activeKeyId: activeKeyId(),
    encryptedAt: new Date().toISOString(),
    rows,
  });
}

/** Pase idempotente para SQLite local. Valida también los envelopes existentes. */
export function encryptExistingIntegrationConfigs(db: DatabaseSync): number {
  const rows = db
    .prepare('SELECT id, provider, owner_user_id, config_json FROM integration_connections')
    .all() as unknown as IntegrationConfigRow[];
  let encrypted = 0;
  db.exec('BEGIN');
  try {
    const update = db.prepare(
      'UPDATE integration_connections SET config_json = ? WHERE id = ? AND config_json = ?',
    );
    for (const row of rows) {
      const replacement = encryptedReplacement(row);
      if (replacement === null) continue;
      update.run(replacement, row.id, row.config_json);
      if (isEncryptedIntegrationConfig(replacement)) encrypted += 1;
    }
    const stored = db.prepare('SELECT value_json FROM platform_settings WHERE key = ?').get(MARKER_KEY) as
      | { value_json: string }
      | undefined;
    if (!markerIsCurrent(stored?.value_json, encrypted)) {
      db.prepare(
        `INSERT INTO platform_settings (key, value_json) VALUES (?, ?)
         ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json`,
      ).run(MARKER_KEY, marker(encrypted));
    }
    db.exec('COMMIT');
    return encrypted;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

/** Pase portable para PostgreSQL, ejecutado desde la CLI después del deploy. */
export async function encryptExistingIntegrationConfigsOnAdapter(
  db: DatabaseAdapter,
): Promise<number> {
  return db.transaction(async () => {
    const rows = await db.query<IntegrationConfigRow>(
      'SELECT id, provider, owner_user_id, config_json FROM integration_connections',
    );
    let encrypted = 0;
    for (const row of rows) {
      const replacement = encryptedReplacement(row);
      if (replacement === null) continue;
      await db.execute(
        'UPDATE integration_connections SET config_json = ? WHERE id = ? AND config_json = ?',
        [replacement, row.id, row.config_json],
      );
      if (isEncryptedIntegrationConfig(replacement)) encrypted += 1;
    }
    const remaining = await db.queryRow<{ total: number }>(
      `SELECT COUNT(*) AS total FROM integration_connections
        WHERE config_json NOT IN ('', '{}') AND config_json NOT LIKE 'enc:cfg:v1:%'`,
    );
    if ((remaining?.total ?? 0) !== 0) {
      throw new Error('Quedaron configuraciones de integración sin cifrar; se revirtió el pase.');
    }
    const stored = await db.queryRow<{ value_json: string }>(
      'SELECT value_json FROM platform_settings WHERE key = ?',
      [MARKER_KEY],
    );
    if (!markerIsCurrent(stored?.value_json, encrypted)) {
      await db.execute(
        `INSERT INTO platform_settings (key, value_json) VALUES (?, ?)
         ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json`,
        [MARKER_KEY, marker(encrypted)],
      );
    }
    return encrypted;
  });
}

export function storedIntegrationConfigKeyId(stored: string): string | null {
  return integrationConfigKeyId(stored);
}
