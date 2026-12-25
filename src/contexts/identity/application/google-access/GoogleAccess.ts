import { AccountSuspendedError } from '../../domain/errors/AccountSuspendedError';
import { GoogleAccountInUseError } from '../../domain/errors/GoogleAccountInUseError';
import { IncorrectPasswordError } from '../../domain/errors/IncorrectPasswordError';
import type { PasswordHasher } from '../../domain/PasswordHasher';
import type { GoogleIdentity, GoogleIdentityRepository } from '../../domain/repositories/GoogleIdentityRepository';
import type { UserAccountRepository } from '../../domain/repositories/UserAccountRepository';

/**
 * `entrar`: esa cuenta de Google ya abre una cuenta local. `vincular`: hay una cuenta con ese
 * correo, pero falta confirmar su contraseña una vez. `crear`: no hay ninguna.
 */
export type GoogleArrival = { step: 'entrar'; userId: string; email: string } | { step: 'vincular' } | { step: 'crear' };

/** Entrar con Google en el programa de PC. La contraseña local nunca desaparece. */
export class GoogleAccess {
  public constructor(
    private readonly accounts: UserAccountRepository,
    private readonly identities: GoogleIdentityRepository,
    private readonly hasher: PasswordHasher,
  ) {}

  public async arrive(identity: GoogleIdentity): Promise<GoogleArrival> {
    const userId = await this.identities.findUserId(identity.subject);
    const account = userId ? await this.accounts.findById(userId) : null;
    if (account) {
      if (account.isSuspended()) throw new AccountSuspendedError();
      return { step: 'entrar', userId: account.accountId(), email: account.accountEmail() };
    }
    // Que el correo coincida no basta: en esta PC nadie comprobó de quién era al crear la cuenta.
    return { step: (await this.accounts.findByEmail(identity.email)) ? 'vincular' : 'crear' };
  }

  public async link(userId: string, identity: GoogleIdentity): Promise<void> {
    const owner = await this.identities.findUserId(identity.subject);
    if (owner && owner !== userId) throw new GoogleAccountInUseError();
    await this.identities.save(userId, identity);
  }

  public async linked(userId: string): Promise<GoogleIdentity | null> {
    return this.identities.findByUser(userId);
  }

  /** Vincular o quitar Google desde Seguridad exige la contraseña de la cuenta. */
  public async linkConfirmed(userId: string, password: string, identity: GoogleIdentity): Promise<void> {
    await this.confirm(userId, password);
    await this.link(userId, identity);
  }

  public async unlinkConfirmed(userId: string, password: string): Promise<void> {
    await this.confirm(userId, password);
    await this.identities.remove(userId);
  }

  private async confirm(userId: string, password: string): Promise<void> {
    const account = await this.accounts.findById(userId);
    if (!account || !this.hasher.verify(password, account.storedPasswordHash())) throw new IncorrectPasswordError();
  }
}
