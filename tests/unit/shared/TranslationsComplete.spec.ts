import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { LANGUAGES, type Language } from '@/shared/domain/language';
import { walkthroughTexts } from '@/app/bienvenida/walkthroughTexts';
import { WALKTHROUGH_STEPS } from '@/app/bienvenida/walkthroughSteps';
import { languageTexts } from '@/components/language/languageTexts';
import { appearanceTexts } from '@/components/appearance/appearanceTexts';
import { PALETTES } from '@/components/appearance/appearancePreferences';
import { registerErrorText, registerTexts } from '@/app/registro/registerTexts';
import { loginErrorText, loginTexts } from '@/app/login/loginTexts';
import { navigationTexts } from '@/components/navigationTexts';
import { desktopGuideTexts } from '@/components/desktop/desktopGuideTexts';
import { synchronizationTexts } from '@/components/desktop/synchronizationTexts';
import { desktopSettingsTexts } from '@/app/(app)/configuracion/desktopSettingsTexts';

type Dictionary = Record<Language, unknown>;
const isDictionary = (value: unknown): value is Dictionary =>
  typeof value === 'object' && value !== null && LANGUAGES.every((language) => language.id in value) && Object.keys(value).length === LANGUAGES.length;

// Todos los diccionarios del proyecto: cualquier `*Texts.ts` nuevo entra solo en esta prueba.
const SOURCES = path.resolve(__dirname, '../../../src');
let loaded: Promise<{ name: string; texts: Dictionary }[]> | null = null;
function loadDictionaries(): Promise<{ name: string; texts: Dictionary }[]> {
  loaded ??= Promise.all(
    (fs.readdirSync(SOURCES, { recursive: true }) as string[])
      .filter((file) => file.endsWith('Texts.ts'))
      .map(async (file) => {
        const exports = (await import(/* @vite-ignore */ path.join(SOURCES, file))) as Record<string, unknown>;
        return Object.entries(exports).filter(([, value]) => isDictionary(value)).map(([name, value]) => ({ name: `${file.split(path.sep).join('/')} · ${name}`, texts: value as Dictionary }));
      }),
  ).then((groups) => groups.flat());
  return loaded;
}

/** Forma de un diccionario: cada clave con su tipo (texto, función con n argumentos, lista de n elementos). */
function shape(value: unknown, trail = ''): string[] {
  if (value === null) return [`${trail}:null`];
  if (typeof value === 'string') return [`${trail}:text`];
  if (typeof value === 'function') return [`${trail}:function/${value.length}`];
  if (Array.isArray(value)) return [`${trail}:list/${value.length}`, ...value.flatMap((item, index) => shape(item, `${trail}[${index}]`))];
  if (typeof value === 'object') return Object.keys(value).sort().flatMap((key) => shape((value as Record<string, unknown>)[key], trail ? `${trail}.${key}` : key));
  return [`${trail}:${typeof value}`];
}

/** Todos los textos que acaban en pantalla; las funciones se prueban con valores de muestra. */
function leaves(value: unknown, trail = ''): [string, string][] {
  if (typeof value === 'string') return [[trail, value]];
  if (typeof value === 'function') return [[trail, String((value as (...parameters: unknown[]) => unknown)(...Array.from({ length: value.length }, (_, index) => index + 2)))]];
  if (Array.isArray(value)) return value.flatMap((item, index) => leaves(item, `${trail}[${index}]`));
  if (typeof value === 'object' && value !== null) return Object.entries(value).flatMap(([key, item]) => leaves(item, trail ? `${trail}.${key}` : key));
  return [];
}

describe('Textos en español e inglés', () => {
  it('encuentra los diccionarios de las pantallas traducidas', async () => {
    const names = (await loadDictionaries()).map((dictionary) => dictionary.name);
    for (const expected of ['walkthroughTexts', 'languageTexts', 'navigationTexts', 'appearanceTexts', 'desktopHomeTexts', 'registerTexts', 'loginTexts', 'desktopSettingsTexts', 'synchronizationTexts', 'desktopGuideTexts']) {
      expect(names.some((name) => name.endsWith(`· ${expected}`)), expected).toBe(true);
    }
  });

  it('cada diccionario tiene las mismas claves en los dos idiomas y ningún texto vacío', async () => {
    for (const { name, texts } of await loadDictionaries()) {
      // `null` marca un texto que a propósito solo existe en un idioma (p. ej. el aviso de traducción parcial).
      const comparable = (language: Language) => shape(texts[language]).map((entry) => entry.replace(/:(text|null)$/, ':text'));
      expect(comparable('en'), name).toEqual(comparable('es'));
      for (const language of LANGUAGES) {
        for (const [key, text] of leaves(texts[language.id])) expect(text.trim(), `${name} ${language.id}: ${key}`).not.toBe('');
      }
    }
  });

  it('ningún texto de marcador quedó sin escribir', async () => {
    for (const { name, texts } of await loadDictionaries()) {
      for (const language of LANGUAGES) {
        for (const [key, text] of leaves(texts[language.id])) expect(text, `${name} ${language.id}: ${key}`).not.toMatch(/TODO|FIXME|undefined|\[object/);
      }
    }
  });
});

describe('Recorrido de bienvenida: textos', () => {
  it('cada paso tiene título y nombre corto en los dos idiomas', () => {
    for (const language of LANGUAGES) {
      const texts = walkthroughTexts[language.id];
      for (const step of WALKTHROUGH_STEPS) {
        expect(texts[step].title.trim(), `${language.id} ${step}`).not.toBe('');
        expect(texts.stepNames[step].trim(), `${language.id} ${step}`).not.toBe('');
      }
      expect(texts.progress(2, 6)).toMatch(/2.*6/);
    }
  });

  it('el inglés no se quedó con frases en español', () => {
    const english = leaves(walkthroughTexts.en).map(([, text]) => text).join('\n');
    // Solo se cita en español lo que la pantalla enseña en español (nombres de botones y de la carpeta de Drive).
    const withoutQuotes = english.replace(/“[^”]*”/g, '');
    expect(withoutQuotes).not.toMatch(/[áéíóúñ¿¡]/);
    expect(withoutQuotes).not.toMatch(/\b(consulta|carpeta|copia|contraseña|siguiente|paciente)\b/i);
  });

  it('explica por qué importa la copia y que va cifrada, sin prometer lo que el programa no hace', () => {
    for (const language of LANGUAGES) {
      const text = leaves(walkthroughTexts[language.id]).map(([, value]) => value).join('\n').toLowerCase();
      expect(text).toMatch(language.id === 'es' ? /cifrad/ : /encrypt/);
      expect(text).toContain('google drive');
      // La copia no es automática y EscuchaInterna no puede confirmar la subida a la nube.
      expect(text).not.toMatch(language.id === 'es' ? /se guarda sola|copia automática|automáticamente cada/ : /automatic backup|backs up automatically|saved automatically/);
    }
  });

  it('nombra los botones y pantallas tal como se llaman en el programa', () => {
    for (const language of LANGUAGES) {
      const tour = walkthroughTexts[language.id];
      const menu = navigationTexts[language.id].items;
      // Volver a abrirlo: Ayuda › tarjeta «Recorrido de bienvenida».
      expect(tour.skipHint).toContain(menu['/ayuda']);
      expect(tour.cierre.unprotectedHint).toContain(menu['/ayuda']);
      expect(tour.cierre.unprotectedHint).toContain(desktopGuideTexts[language.id].tour.title);
      // Actualizar la copia: Ajustes › Respaldo y sincronización › Publicar cambios.
      expect(tour.cierre.keep).toContain(menu['/configuracion']);
      expect(tour.cierre.keep).toContain(desktopSettingsTexts[language.id].links.backup.title);
      expect(tour.cierre.keep).toContain(synchronizationTexts[language.id].publish);
    }
  });
});

describe('Textos de las pantallas traducidas', () => {
  it('el aviso de traducción parcial solo aparece en inglés y nombra lo que sigue en español', () => {
    expect(languageTexts.es.partial).toBeNull();
    expect(languageTexts.en.partial).toMatch(/Spanish/);
    for (const section of ['/inicio', '/agenda', '/pacientes', '/pagos', '/biblioteca']) expect(languageTexts.en.partial).toContain(navigationTexts.en.items[section]);
  });

  it('las paletas conservan en español los nombres de siempre', () => {
    for (const palette of PALETTES) {
      expect(appearanceTexts.es.palettes[palette.id]).toEqual({ name: palette.name, description: palette.description, simpleDescription: palette.simpleDescription });
      expect(appearanceTexts.en.palettes[palette.id].name).not.toBe(palette.name);
    }
  });

  it('el menú en español no cambia y el inglés nombra las mismas secciones', () => {
    expect(Object.values(navigationTexts.es.items)).toEqual(['Hoy', 'Agenda', 'Pacientes', 'Cobros', 'Biblioteca', 'Asistente', 'Ajustes', 'Ayuda']);
    expect(Object.values(navigationTexts.en.items)).toEqual(['Today', 'Calendar', 'Patients', 'Payments', 'Library', 'Assistant', 'Settings', 'Help']);
    expect(Object.keys(navigationTexts.en.banner.sections).sort()).toEqual(Object.keys(navigationTexts.es.banner.sections).sort());
    expect(Object.keys(navigationTexts.en.banner.pages).sort()).toEqual(Object.keys(navigationTexts.es.banner.pages).sort());
  });

  it('los avisos de cuenta salen en el idioma del programa, nunca mezclados', () => {
    // En la construcción final los nombres de clase se minifican: la regla llega aparte, reconocida con `instanceof`.
    class a extends Error {}
    const weak = new a('La contraseña debe tener al menos 10 caracteres.');
    expect(weak.name).not.toBe('WeakPasswordError');
    expect(registerErrorText(weak, 'es', 'WeakPasswordError')).toBe('La contraseña debe tener al menos 10 caracteres.');
    expect(registerErrorText(weak, 'en', 'WeakPasswordError')).toMatch(/stronger password/);
    expect(registerErrorText(weak, 'en', 'EmailAlreadyRegisteredError')).toMatch(/already has an account/);
    expect(registerErrorText(weak, 'en', 'TermsNotAcceptedError')).toMatch(/terms and conditions/);
    // Una regla sin versión inglesa nunca se cuela en español: sale el aviso general.
    expect(registerErrorText(new Error('El nombre completo es obligatorio.'), 'en')).toBe(registerTexts.en.failed);
    expect(registerErrorText(new Error('El nombre completo es obligatorio.'), 'es')).toBe('El nombre completo es obligatorio.');
    expect(registerErrorText('no es un error', 'es')).toBe(registerTexts.es.failed);
    expect(loginErrorText(new Error('Tu cuenta está suspendida.'), 'en')).toBe(loginTexts.en.failed);
    expect(loginErrorText(new Error('Tu cuenta está suspendida.'), 'en', 'AccountSuspendedError')).toBe('Your account is suspended.');
    expect(loginErrorText(new Error('Tu cuenta está suspendida.'), 'es', 'AccountSuspendedError')).toBe('Tu cuenta está suspendida.');
    expect(loginTexts.es.locked(1)).toContain('1 minuto.');
    expect(loginTexts.en.locked(3)).toContain('3 minutes.');
  });
});
