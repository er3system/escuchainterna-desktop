import type { UUID } from '@haskou/value-objects';
import type { DatabaseAdapter } from '@/shared/infrastructure/persistence/DatabaseAdapter';
import { getDatabaseAdapter } from '@/shared/infrastructure/persistence/SqliteAdapter';
import type { WelcomeWalkthroughRepository } from '../../domain/repositories/WelcomeWalkthroughRepository';
import { WelcomeWalkthrough } from '../../domain/WelcomeWalkthrough';
import { WalkthroughOutcome } from '../../domain/value-objects/WalkthroughOutcome';

const KEY = 'desktop_walkthrough';

/**
 * Guarda la constancia en `user_preferences` (migración v14), por cuenta. No es contenido
 * clínico y no necesita esquema nuevo: viaja con la consulta en respaldos y sincronización.
 */
export class SqliteWelcomeWalkthroughRepository implements WelcomeWalkthroughRepository {
  public constructor(private readonly db: DatabaseAdapter = getDatabaseAdapter()) {}

  public async find(user: UUID): Promise<WelcomeWalkthrough> {
    const row = await this.db.queryRow<{ value: string }>(
      'SELECT value FROM user_preferences WHERE owner_user_id = ? AND key = ?',
      [user.toString(), KEY],
    );
    if (!row) return WelcomeWalkthrough.notOffered();
    try {
      return WelcomeWalkthrough.closedWith(WalkthroughOutcome.create(row.value));
    } catch {
      // Un valor ilegible cuenta como «ya se cerró»: nunca se le impone el recorrido a quien ya trabaja.
      return WelcomeWalkthrough.closedWith(WalkthroughOutcome.skipped());
    }
  }

  public async save(user: UUID, walkthrough: WelcomeWalkthrough): Promise<void> {
    const value = walkthrough.toPrimitives();
    if (value === null) {
      await this.db.execute('DELETE FROM user_preferences WHERE owner_user_id = ? AND key = ?', [user.toString(), KEY]);
      return;
    }
    await this.db.execute(
      `INSERT INTO user_preferences (owner_user_id, key, value, updated_at)
         VALUES (?, ?, ?, ?)
         ON CONFLICT(owner_user_id, key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
      [user.toString(), KEY, value, new Date().toISOString()],
    );
  }
}
