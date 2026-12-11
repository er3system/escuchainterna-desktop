import { randomUUID } from 'node:crypto';
import type { UUID } from '@haskou/value-objects';
import type { CalendarFeedRepository } from '../../domain/repositories/CalendarFeedRepository';
import { CalendarFeedAddress } from '../../domain/value-objects/CalendarFeedAddress';
import { decryptIntegrationConfig, encryptIntegrationConfig } from '@/shared/infrastructure/crypto/IntegrationConfigEncryption';
import { getDatabaseAdapter } from '@/shared/infrastructure/persistence/SqliteAdapter';
import type { DatabaseAdapter } from '@/shared/infrastructure/persistence/DatabaseAdapter';

/** Fila propia en `integration_connections`: no necesita migración (el proveedor es texto libre). */
export const CALENDAR_FEED_PROVIDER = 'google_calendar_ical';

/**
 * Dirección iCal personal por profesional. Es un secreto (quien la tenga lee
 * ese calendario), así que se guarda cifrada igual que las demás credenciales
 * y nunca sale en exportaciones.
 */
export class SqliteCalendarFeedRepository implements CalendarFeedRepository {
  public constructor(private readonly db: DatabaseAdapter = getDatabaseAdapter()) {}

  public async find(owner: UUID): Promise<CalendarFeedAddress | null> {
    const ownerUserId = owner.toString();
    const row = await this.db.queryRow<{ id: string; config_json: string }>(
      "SELECT id, config_json FROM integration_connections WHERE owner_user_id = ? AND provider = ? AND status = 'conectado'",
      [ownerUserId, CALENDAR_FEED_PROVIDER],
    );
    if (!row) return null;
    try {
      const config = decryptIntegrationConfig(row.config_json, {
        id: row.id,
        provider: CALENDAR_FEED_PROVIDER,
        ownerUserId,
      });
      return CalendarFeedAddress.create(config.feed_address ?? '');
    } catch {
      return null; // cifrado alterado o dirección ya no válida: se trata como no conectada
    }
  }

  public async save(owner: UUID, address: CalendarFeedAddress): Promise<void> {
    const ownerUserId = owner.toString();
    await this.db.transaction(async () => {
      const id =
        (
          await this.db.queryRow<{ id: string }>(
            'SELECT id FROM integration_connections WHERE owner_user_id = ? AND provider = ?',
            [ownerUserId, CALENDAR_FEED_PROVIDER],
          )
        )?.id ?? randomUUID();
      const encrypted = encryptIntegrationConfig(
        { feed_address: address.toString() },
        { id, provider: CALENDAR_FEED_PROVIDER, ownerUserId },
      );
      await this.db.execute(
        `INSERT INTO integration_connections (id, provider, owner_user_id, status, config_json, connected_at)
         VALUES (?, ?, ?, 'conectado', ?, ?)
         ON CONFLICT(provider, owner_user_id) DO UPDATE SET
           status = 'conectado', config_json = excluded.config_json, connected_at = excluded.connected_at`,
        [id, CALENDAR_FEED_PROVIDER, ownerUserId, encrypted, new Date().toISOString()],
      );
    });
  }

  public async remove(owner: UUID): Promise<void> {
    await this.db.execute(
      "UPDATE integration_connections SET status = 'desconectado', config_json = '{}', connected_at = NULL WHERE owner_user_id = ? AND provider = ?",
      [owner.toString(), CALENDAR_FEED_PROVIDER],
    );
  }
}
