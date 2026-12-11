import { describe, expect, it } from 'vitest';
import {
  DEFAULT_LANGUAGE,
  LANGUAGES,
  LANGUAGE_COOKIE,
  languageCookie,
  languageFromSystem,
  parseLanguage,
  resolveLanguage,
  translations,
} from '@/shared/domain/language';
import { TRANSLATED_SCREENS, screenLanguage } from '@/components/language/translatedScreens';

/** Idioma del programa: español e inglés, elegible y recordado; el inicial lo da Windows. */
describe('Idioma del programa', () => {
  it('ofrece español e inglés, con español por omisión', () => {
    expect(LANGUAGES.map((language) => language.id)).toEqual(['es', 'en']);
    expect(LANGUAGES.map((language) => language.name)).toEqual(['Español', 'English']);
    expect(DEFAULT_LANGUAGE).toBe('es');
  });

  it('solo acepta los idiomas que existen', () => {
    expect(parseLanguage('es')).toBe('es');
    expect(parseLanguage('en')).toBe('en');
    for (const value of ['EN', 'fr', '', 'en-US', null, undefined]) expect(parseLanguage(value)).toBeNull();
  });

  it('toma el idioma inicial de las preferencias de Windows', () => {
    // Cabecera Accept-Language tal como la envía la ventana del programa.
    expect(languageFromSystem('en-US,en;q=0.9')).toBe('en');
    expect(languageFromSystem('es-CO,es;q=0.9,en;q=0.8')).toBe('es');
    // El peso manda sobre el orden en que se escriben.
    expect(languageFromSystem('es;q=0.5,en;q=0.9')).toBe('en');
    // Lo que no es español ni inglés se salta; q=0 significa «no lo quiero».
    expect(languageFromSystem('fr-FR,fr;q=0.9,en;q=0.7,es;q=0.6')).toBe('en');
    expect(languageFromSystem('en;q=0,es;q=0.3')).toBe('es');
    // Lista de etiquetas ya ordenada (idiomas preferidos del sistema).
    expect(languageFromSystem(['pt-BR', 'en_GB', 'es-ES'])).toBe('en');
    expect(languageFromSystem(['ES-419'])).toBe('es');
  });

  it('cae en español cuando el sistema no da ninguna pista útil', () => {
    for (const value of [null, undefined, '', 'de-DE,fr;q=0.8', '*', []]) expect(languageFromSystem(value)).toBe('es');
  });

  it('respeta lo que la persona eligió por encima del sistema', () => {
    expect(resolveLanguage({ stored: 'es', system: 'en-US,en' })).toBe('es');
    expect(resolveLanguage({ stored: 'en', system: 'es-CO' })).toBe('en');
    // Sin elección guardada (o con una ilegible) decide Windows.
    expect(resolveLanguage({ stored: null, system: 'en-US' })).toBe('en');
    expect(resolveLanguage({ stored: 'klingon', system: 'en-GB' })).toBe('en');
    expect(resolveLanguage({})).toBe('es');
  });

  it('recuerda la elección un año en este equipo', () => {
    expect(LANGUAGE_COOKIE).toBe('ei-lang');
    expect(languageCookie('en')).toBe('ei-lang=en; path=/; max-age=31536000; samesite=lax');
    expect(languageCookie('es')).toContain('ei-lang=es;');
  });

  it('con el programa en inglés, una pantalla sin traducir declara que sigue en español', () => {
    for (const screen of TRANSLATED_SCREENS) {
      expect(screenLanguage(screen, 'en')).toBe('en');
      expect(screenLanguage(`${screen}/`, 'en')).toBe('en');
    }
    for (const screen of ['/inicio', '/agenda', '/pacientes', '/pacientes/abc/historia', '/pagos', '/biblioteca', '/configuracion/perfil', '/ayuda/mensajes']) {
      expect(screenLanguage(screen, 'en'), screen).toBe('es');
    }
    // En español no hay nada que declarar.
    for (const screen of ['/inicio', '/configuracion', '/ayuda']) expect(screenLanguage(screen, 'es')).toBe('es');
  });

  it('declara cada texto en los dos idiomas', () => {
    const texts = translations({ greeting: 'Hola' }, { greeting: 'Hello' });
    expect(texts.es.greeting).toBe('Hola');
    expect(texts.en.greeting).toBe('Hello');
  });
});
