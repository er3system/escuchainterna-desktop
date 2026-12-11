/**
 * Preferencias clínicas por usuario (expediente v2). Por ahora una sola: la
 * plantilla-modelo por defecto al iniciar una historia clínica (§3). Módulo PURO.
 */

/** Clave de la preferencia "plantilla por defecto" en `user_preferences`. */
export const HISTORIA_DEFAULT_TEMPLATE_KEY = 'historia_default_template';

/** Claves de los predeterminados de notas guiadas (docs/notas-por-modelo.md). */
export const NOTE_DEFAULT_MODEL_KEY = 'nota_modelo_defecto';
export const NOTE_DEFAULT_FORMAT_KEY = 'nota_formato_defecto';

/** Normaliza el id de plantilla por defecto: vacío o nulo ⇒ sin preferencia. */
export function normalizeDefaultTemplateId(value: string | null | undefined): string | null {
  const trimmed = (value ?? '').trim();
  return trimmed === '' ? null : trimmed;
}
