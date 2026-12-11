import path from 'node:path';

/** La edición se decide en el servidor; nunca se acepta desde el navegador. */
export function isDesktopEdition(): boolean {
  return process.env.ESCUCHAINTERNA_DESKTOP === '1';
}

/** Canales que solo dejan un registro en esta edición, sin servicio de entrega. */
export async function locallyRecordedMessageChannels(ownerUserId: string): Promise<Array<'whatsapp' | 'email'>> {
  if (!isDesktopEdition()) return [];
  const { SqlitePersonalProviderRepository } = await import('@/contexts/practitioner/infrastructure/persistence/SqlitePersonalProviderRepository');
  return await new SqlitePersonalProviderRepository().find(ownerUserId, 'resend') ? ['whatsapp'] : ['whatsapp', 'email'];
}

/**
 * Programa de PC sin clave personal de IA: no hay un modelo que responda, así que lo que se
 * presenta como «IA» no se ofrece (misma condición con la que `createAssistantEngine` decide
 * usar la clave). En la edición web siempre es false.
 */
export async function aiUnavailableLocally(ownerUserId: string): Promise<boolean> {
  if (!isDesktopEdition()) return false;
  const { aiCloudEnabled } = await import('@/shared/infrastructure/ai-billing/aiCloudGate');
  if (!(await aiCloudEnabled())) return true;
  const { SqlitePersonalProviderRepository } = await import('@/contexts/practitioner/infrastructure/persistence/SqlitePersonalProviderRepository');
  return (await new SqlitePersonalProviderRepository().activeAi(ownerUserId)) === null;
}

/** Rutas de datos locales para la pantalla de configuración, sin credenciales. */
export function desktopDataLocations(): { databaseDirectory: string; uploadsDirectory: string } {
  const databasePath = path.resolve(process.cwd(), process.env.DATABASE_PATH ?? './data/escuchainterna.db');
  return {
    databaseDirectory: path.dirname(databasePath),
    uploadsDirectory: path.resolve(process.cwd(), process.env.UPLOADS_PATH ?? './data/uploads'),
  };
}
