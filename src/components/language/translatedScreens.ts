import type { Language } from '@/shared/domain/language';

/**
 * Pantallas de la consulta (grupo `(app)`) que ya se leen en inglés. Las demás siguen en
 * español: con el programa en inglés se marcan con `lang="es"`, para que un lector de
 * pantalla las pronuncie como lo que son. Al traducir una pantalla se añade aquí
 * (ver `docs/idiomas.md`). Módulo puro: lo comparten el contenedor de rutas y sus pruebas.
 */
export const TRANSLATED_SCREENS: readonly string[] = ['/configuracion', '/configuracion/apariencia', '/configuracion/sincronizacion', '/ayuda'];

/** Idioma en que está escrito el contenido de una pantalla de la consulta. */
export function screenLanguage(pathname: string, language: Language): Language {
  if (language === 'es') return 'es';
  return TRANSLATED_SCREENS.includes(pathname.replace(/\/+$/, '')) ? language : 'es';
}
