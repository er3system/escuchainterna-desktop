/**
 * Idiomas en los que se ofrece el programa. Módulo puro: lo usan por igual el servidor,
 * los client components y las pruebas. El dominio y el código siguen en español; aquí solo
 * se decide en qué idioma se muestran los textos de la interfaz.
 */
export const LANGUAGES = [
  { id: 'es', name: 'Español' },
  { id: 'en', name: 'English' },
] as const;

export type Language = (typeof LANGUAGES)[number]['id'];

/** El programa nació en español: es el idioma cuando no hay otra pista. */
export const DEFAULT_LANGUAGE: Language = 'es';

/** Cookie donde se recuerda el idioma elegido en este equipo (igual que la apariencia). */
export const LANGUAGE_COOKIE = 'ei-lang';
export const LANGUAGE_COOKIE_MAX_AGE = 31536000;

export function parseLanguage(value: string | null | undefined): Language | null {
  return LANGUAGES.some((language) => language.id === value) ? (value as Language) : null;
}

/**
 * Idioma inicial según el sistema: la primera preferencia de Windows que sea español o
 * inglés. Acepta la cabecera `Accept-Language` («es-CO,es;q=0.9,en;q=0.8») o una lista de
 * etiquetas ya ordenada (`navigator.languages`, idiomas preferidos de Windows).
 */
export function languageFromSystem(preferences: string | readonly string[] | null | undefined): Language {
  if (!preferences) return DEFAULT_LANGUAGE;
  const tags =
    typeof preferences === 'string'
      ? preferences
          .split(',')
          .map((part, index) => {
            const [tag, ...parameters] = part.trim().split(';');
            const quality = parameters.map((parameter) => parameter.trim()).find((parameter) => parameter.startsWith('q='));
            const weight = quality ? Number(quality.slice(2)) : 1;
            return { tag: tag.trim(), weight: Number.isFinite(weight) ? weight : 0, index };
          })
          .filter((entry) => entry.tag && entry.weight > 0)
          .sort((a, b) => b.weight - a.weight || a.index - b.index)
          .map((entry) => entry.tag)
      : preferences;
  for (const tag of tags) {
    const language = parseLanguage(String(tag).toLowerCase().split(/[-_]/)[0]);
    if (language) return language;
  }
  return DEFAULT_LANGUAGE;
}

/** Lo que la persona eligió manda; si nunca eligió, decide el idioma del sistema. */
export function resolveLanguage(choice: { stored?: string | null; system?: string | readonly string[] | null }): Language {
  return parseLanguage(choice.stored) ?? languageFromSystem(choice.system);
}

/** Texto de la cookie que recuerda el idioma (un año, como las de apariencia). */
export function languageCookie(language: Language): string {
  return `${LANGUAGE_COOKIE}=${language}; path=/; max-age=${LANGUAGE_COOKIE_MAX_AGE}; samesite=lax`;
}

/** Los mismos textos en cada idioma. La forma del español obliga a la del inglés. */
export type Translations<Texts> = Readonly<Record<Language, Texts>>;

/**
 * Declara los textos de una pantalla en los dos idiomas. Si en inglés falta o sobra una
 * clave respecto del español, el proyecto no compila: no puede quedar un texto sin traducir.
 */
export function translations<Texts>(es: Texts, en: NoInfer<Texts>): Translations<Texts> {
  return { es, en };
}
