export interface GoogleIdentity {
  /** Identificador estable que da Google; el correo puede cambiar. */
  subject: string;
  email: string;
}

export interface GoogleIdentityRepository {
  findUserId(subject: string): Promise<string | null>;
  findByUser(userId: string): Promise<GoogleIdentity | null>;
  /** Sustituye la que la cuenta tuviera vinculada. */
  save(userId: string, identity: GoogleIdentity): Promise<void>;
  remove(userId: string): Promise<void>;
}
