import { beforeEach, describe, expect, it, vi } from 'vitest';
import { InvalidCredentialsError } from '@/contexts/identity/domain/errors/InvalidCredentialsError';
import { googleTexts } from '@/app/login/googleTexts';
import { loginTexts } from '@/app/login/loginTexts';

const mocks = vi.hoisted(() => ({
  arrive: vi.fn(), link: vi.fn(), login: vi.fn(), totpEnabled: vi.fn(), createSession: vi.fn(), createTotpChallenge: vi.fn(),
  lockStatus: vi.fn(), registerFailedAttempt: vi.fn(), clearLoginAttempts: vi.fn(), read: vi.fn(), consume: vi.fn(),
}));
vi.mock('next/navigation', () => ({ redirect: (to: string) => { throw new Error(`redirect:${to}`); } }));
vi.mock('@/contexts/identity/infrastructure/createIdentityUseCases', () => ({ createIdentityUseCases: () => ({ loginUser: { login: mocks.login }, googleAccess: { arrive: mocks.arrive, link: mocks.link } }) }));
vi.mock('@/contexts/practitioner/infrastructure/persistence/SqlitePractitionerProfileRepository', () => ({ SqlitePractitionerProfileRepository: class { async findByUserId() { return { onboardingCompleted: true }; } } }));
vi.mock('@/shared/infrastructure/auth/session', () => ({ createSession: mocks.createSession, createTotpChallenge: mocks.createTotpChallenge, clearTotpChallenge: vi.fn(), destroySession: vi.fn(), readTotpChallenge: vi.fn(), readTotpRememberAccount: vi.fn() }));
vi.mock('@/shared/infrastructure/auth/loginAttempts', () => ({ lockStatus: mocks.lockStatus, registerFailedAttempt: mocks.registerFailedAttempt, clearLoginAttempts: mocks.clearLoginAttempts }));
vi.mock('@/shared/infrastructure/auth/totp', () => ({ totpEnabled: mocks.totpEnabled, verifyUserTotp: vi.fn() }));
vi.mock('@/shared/infrastructure/persistence/SqliteAdapter', () => ({ getDatabaseAdapter: () => ({ queryRow: async () => ({ role: 'psychologist' }), transaction: (work: () => unknown) => work() }) }));
vi.mock('@/shared/infrastructure/auth/rememberedAccount', () => ({ rememberAccount: vi.fn() }));
vi.mock('@/shared/infrastructure/i18n/requestLanguage', () => ({ requestLanguage: async () => 'es' }));
vi.mock('@/shared/infrastructure/auth/desktopGoogleIdentity', () => ({ readGoogleTicket: mocks.read, consumeGoogleTicket: mocks.consume }));

import { continueWithGoogleAction, linkGoogleAction } from '@/app/login/actions';

const ana = { subject: 'google-ana', email: 'ana@example.test' };
const form = (password: string) => { const data = new FormData(); data.set('googleTicket', 'x'); data.set('password', password); return data; };

describe('acciones de Continuar con Google', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.read.mockReturnValue(ana);
    mocks.lockStatus.mockResolvedValue({ locked: false, minutesLeft: 0 });
    mocks.totpEnabled.mockResolvedValue(false);
    mocks.login.mockResolvedValue({ userId: 'u-ana' });
  });

  it('con verificación en dos pasos, Google no abre la sesión por sí solo', async () => {
    mocks.totpEnabled.mockResolvedValue(true);
    mocks.arrive.mockResolvedValue({ step: 'entrar', userId: 'u-ana', email: ana.email });
    await expect(continueWithGoogleAction('x', true)).rejects.toThrow('redirect:/login/totp');
    await expect(linkGoogleAction({}, form('ClaveSegura2026'))).rejects.toThrow('redirect:/login/totp');
    expect(mocks.createTotpChallenge).toHaveBeenCalledTimes(2);
    expect(mocks.createSession).not.toHaveBeenCalled();
  });

  it('sin cuenta vinculada dice qué falta y no abre nada', async () => {
    mocks.arrive.mockResolvedValue({ step: 'vincular' });
    expect(await continueWithGoogleAction('x', true)).toEqual({ step: 'vincular' });
    mocks.read.mockReturnValue(null);
    expect(await continueWithGoogleAction('x', true)).toEqual({ error: googleTexts.es.expired });
    expect(mocks.createSession).not.toHaveBeenCalled();
    expect(mocks.consume).not.toHaveBeenCalled();
  });

  it('las contraseñas equivocadas al vincular cuentan para el bloqueo', async () => {
    mocks.login.mockRejectedValue(new InvalidCredentialsError());
    mocks.registerFailedAttempt.mockResolvedValueOnce({ locked: false, minutesLeft: 0 }).mockResolvedValueOnce({ locked: true, minutesLeft: 15 });
    expect(await linkGoogleAction({}, form('mala'))).toEqual({ error: googleTexts.es.wrongPassword });
    expect(await linkGoogleAction({}, form('mala'))).toEqual({ error: loginTexts.es.locked(15) });
    expect(mocks.registerFailedAttempt).toHaveBeenCalledWith(ana.email);
    mocks.login.mockClear();
    mocks.lockStatus.mockResolvedValue({ locked: true, minutesLeft: 9 });
    expect(await linkGoogleAction({}, form('ClaveSegura2026'))).toEqual({ error: loginTexts.es.locked(9) });
    expect(mocks.login).not.toHaveBeenCalled();
    expect(mocks.link).not.toHaveBeenCalled();
  });
});
