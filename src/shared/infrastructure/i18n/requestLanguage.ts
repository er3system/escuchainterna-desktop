import { cookies, headers } from 'next/headers';
import { DEFAULT_LANGUAGE, LANGUAGE_COOKIE, resolveLanguage, type Language } from '@/shared/domain/language';
import { isDesktopEdition } from '@/shared/infrastructure/config/desktopEdition';

/**
 * Idioma de la petición en curso. Solo servidor (lee cookies y cabeceras).
 *
 * El inglés existe, por ahora, únicamente en el programa de PC: la edición web sigue en
 * español sin leer nada del navegador. Para llevarlo también a la web basta quitar esa
 * primera línea (decisión pendiente de la persona usuaria, ver docs/idiomas.md).
 */
export async function requestLanguage(): Promise<Language> {
  if (!isDesktopEdition()) return DEFAULT_LANGUAGE;
  const [jar, incoming] = await Promise.all([cookies(), headers()]);
  return resolveLanguage({ stored: jar.get(LANGUAGE_COOKIE)?.value, system: incoming.get('accept-language') });
}
