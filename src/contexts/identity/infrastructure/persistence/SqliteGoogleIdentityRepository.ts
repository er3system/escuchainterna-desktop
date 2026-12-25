import type { DatabaseAdapter } from '@/shared/infrastructure/persistence/DatabaseAdapter';
import { getDatabaseAdapter } from '@/shared/infrastructure/persistence/SqliteAdapter';
import type { GoogleIdentity, GoogleIdentityRepository } from '../../domain/repositories/GoogleIdentityRepository';

export class SqliteGoogleIdentityRepository implements GoogleIdentityRepository {
  public constructor(private readonly db: DatabaseAdapter = getDatabaseAdapter()) {}

  public async findUserId(subject: string): Promise<string | null> {
    const row = await this.db.queryRow<{ owner_user_id: string }>('SELECT owner_user_id FROM google_identities WHERE subject = ?', [subject]);
    return row?.owner_user_id ?? null;
  }

  public async findByUser(userId: string): Promise<GoogleIdentity | null> {
    return this.db.queryRow<GoogleIdentity>('SELECT subject, email FROM google_identities WHERE owner_user_id = ?', [userId]);
  }

  public async save(userId: string, identity: GoogleIdentity): Promise<void> {
    await this.db.execute(
      `INSERT INTO google_identities (owner_user_id, subject, email, linked_at) VALUES (?, ?, ?, ?)
         ON CONFLICT(owner_user_id) DO UPDATE SET subject = excluded.subject, email = excluded.email, linked_at = excluded.linked_at`,
      [userId, identity.subject, identity.email, new Date().toISOString()],
    );
  }

  public async remove(userId: string): Promise<void> {
    await this.db.execute('DELETE FROM google_identities WHERE owner_user_id = ?', [userId]);
  }
}
