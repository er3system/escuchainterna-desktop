import { getDatabaseAdapter } from '@/shared/infrastructure/persistence/SqliteAdapter';

/**
 * ¿Esta instalación ya tiene alguna cuenta? Solo cuenta filas: no lee datos de
 * nadie. El programa de PC lo usa en el inicio de sesión para avisar cuando la
 * instalación está vacía (en vez de un «correo o contraseña incorrectos» que
 * hace pensar que la cuenta se perdió). La web nunca debe mostrarlo.
 */
export async function installationHasAccounts(): Promise<boolean> {
  const row = await getDatabaseAdapter().queryRow<{ total: number }>('SELECT COUNT(*) AS total FROM users');
  return Number(row?.total ?? 0) > 0;
}
