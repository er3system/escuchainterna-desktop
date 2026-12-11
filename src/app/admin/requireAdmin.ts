import { redirect } from 'next/navigation';
import { createIdentityUseCases } from '@/contexts/identity/infrastructure/createIdentityUseCases';
import { getSessionUserId } from '@/shared/infrastructure/auth/session';
import { isDesktopEdition } from '@/shared/infrastructure/config/desktopEdition';

export interface AdminSession {
  userId: string;
  email: string;
  fullName: string;
}

/**
 * Guard de TODO el hub /admin (páginas y server actions): exige sesión con rol
 * `admin`. Sin sesión → /login; con sesión de otro rol → /inicio.
 */
export async function requireAdmin(): Promise<AdminSession> {
  const userId = await getSessionUserId();
  if (!userId) redirect('/login');

  const context = await createIdentityUseCases().getSessionContext.get(userId);
  if (!context || context.status === 'suspendido') redirect('/login');
  // Programa de PC: no hay panel de plataforma (cuentas, planes, organizaciones). Una
  // cuenta con rol admin trabaja como una consulta más (docs/desktop-simple.md).
  if (isDesktopEdition()) redirect('/inicio');
  if (context.role !== 'admin') redirect('/inicio');

  return { userId: context.userId, email: context.email, fullName: context.fullName };
}
