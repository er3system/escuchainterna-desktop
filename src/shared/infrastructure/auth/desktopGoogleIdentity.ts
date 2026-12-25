import { createHmac, timingSafeEqual } from 'node:crypto';
import { isDesktopEdition } from '../config/desktopEdition';

/** Alcanza para completar el formulario de registro después de volver del navegador. */
const WINDOW_MS = 15 * 60_000;

export interface VerifiedGoogleIdentity {
  subject: string;
  email: string;
  nonce: string;
  expires: number;
}

// Una respuesta usada no vuelve a abrir nada. Un solo proceso: el servidor de esta PC.
const consumed = new Map<string, number>();

/**
 * Identidad que confirmó Google y firmó el proceso principal (`desktop/google-identity.cjs`). La
 * página solo la transporta. `null` si no es suya, venció, ya se usó o no estamos en el programa.
 */
export function readGoogleTicket(ticket: unknown): VerifiedGoogleIdentity | null {
  const secret = process.env.SESSION_SECRET;
  if (!isDesktopEdition() || typeof ticket !== 'string' || !ticket || ticket.length > 2048 || !secret) return null;
  try {
    const origin = process.env.APP_URL ?? '';
    if (!/^http:\/\/127\.0\.0\.1:\d+$/.test(origin)) return null;
    const [encoded, signature, extra] = ticket.split('.');
    if (!encoded || !signature || extra !== undefined) return null;
    const expected = createHmac('sha256', secret).update(`desktop-google-identity:${encoded}`).digest();
    const actual = Buffer.from(signature, 'base64url');
    if (actual.length !== expected.length || !timingSafeEqual(expected, actual)) return null;
    const value = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as Record<string, unknown>;
    const now = Date.now();
    const { subject, email, nonce, issuedAt } = value;
    if (value.origin !== origin || typeof subject !== 'string' || !subject || typeof email !== 'string' || !email.includes('@')
      || typeof nonce !== 'string' || !/^[a-f0-9-]{36}$/.test(nonce) || typeof issuedAt !== 'number' || !Number.isFinite(issuedAt)
      || issuedAt > now || now - issuedAt > WINDOW_MS || consumed.has(nonce)) return null;
    return { subject, email, nonce, expires: issuedAt + WINDOW_MS };
  } catch { return null; }
}

/** Se llama cuando la respuesta ya abrió, creó o vinculó una cuenta. */
export function consumeGoogleTicket(identity: VerifiedGoogleIdentity): void {
  const now = Date.now();
  for (const [nonce, expires] of consumed) if (expires < now) consumed.delete(nonce);
  consumed.set(identity.nonce, identity.expires);
}
