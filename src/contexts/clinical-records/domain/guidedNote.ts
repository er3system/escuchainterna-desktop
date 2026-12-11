import type { ClinicalField, ClinicalSection } from '@/shared/infrastructure/persistence/builtinTemplates';
import type { ClinicalAnswers, ClinicalAnswerValue } from './ClinicalRecord';
import {
  NOTE_FORMATS,
  NOTE_FORMAT_KEYS,
  noteFormatFieldId,
  noteFormatSectionId,
  type NoteFormatKey,
} from './noteFormats';
import {
  NOTE_GUIDES,
  NOTE_MODEL_KEYS,
  noteGuideFieldId,
  noteGuideSectionId,
  type GuideElement,
  type NoteModelKey,
} from './noteGuides';
import { RIESGO_NIVEL_OPTIONS, sessionKindForTemplateId, sessionTemplateForKind } from './sessionTemplates';

/**
 * Composición PURA de una nota de sesión guiada (docs/notas-por-modelo.md).
 *
 * Una nota guiada NO guarda secciones propias para su formato ni para su modelo:
 * se derivan del catálogo en cada lectura, con ids namespaced (`formato:soap`,
 * `modelo:tcc`), y sus respuestas viven cifradas en `answers`. Así el expediente,
 * el PDF, la supervisión y la IA leen la nota guiada con las mismas secciones y
 * respuestas que cualquier otra sesión. Sin Node: usable en cliente.
 */

/** Campo compartido con la sesión clásica: la línea de tiempo lo lee por este id. */
export const TECHNIQUES_FIELD_ID = 'tecnicas';
export const RISK_LEVEL_FIELD_ID = 'riesgo-nivel';
export const RISK_DETAIL_FIELD_ID = 'riesgo-detalle';

/** Lo mínimo que hace falta de una nota para derivar sus secciones. */
export interface GuidedNoteShape {
  modelKey?: NoteModelKey | null;
  noteFormat?: NoteFormatKey | null;
  answers: ClinicalAnswers;
}

export interface SessionNoteShape extends GuidedNoteShape {
  templateId: string | null;
  sections?: ClinicalSection[] | null;
}

function isAnswered(value: ClinicalAnswerValue | undefined): boolean {
  if (value === undefined) return false;
  return Array.isArray(value) ? value.length > 0 : value.trim() !== '';
}

/** Id de la sección de cierre (técnicas y riesgo) de toda nota guiada. */
export const CLOSING_SECTION_ID = 'cierre-sesion';

function flat(value: ClinicalAnswerValue | undefined): string {
  if (value === undefined) return '';
  return (Array.isArray(value) ? value.join(', ') : value).trim();
}

/** ¿La nota es guiada (tiene formato de registro)? Las anteriores no lo tienen. */
export function isGuidedNote(note: { noteFormat?: NoteFormatKey | null }): boolean {
  return note.noteFormat !== null && note.noteFormat !== undefined;
}

function hasAnswersUnder(answers: ClinicalAnswers, sectionId: string): boolean {
  const prefix = `${sectionId}::`;
  return Object.entries(answers).some(([key, value]) => key.startsWith(prefix) && isAnswered(value));
}

/** Sección que aporta un formato de registro; `null` para el formato libre. */
export function noteFormatSection(format: NoteFormatKey, previous = false): ClinicalSection | null {
  const definition = NOTE_FORMATS[format];
  if (definition.fields.length === 0) return null;
  return {
    id: noteFormatSectionId(format),
    title: previous ? `Nota ${definition.name} (formato anterior)` : `Nota ${definition.name}`,
    fields: definition.fields.map((field) => ({
      id: noteFormatFieldId(format, field.id),
      label: `${field.letter} · ${field.label}`,
      type: 'texto_largo',
      placeholder: field.question,
    })),
  };
}

function guideElementField(model: NoteModelKey, element: GuideElement): ClinicalField {
  const id = noteGuideFieldId(model, element.id);
  if (element.kind === 'escala' && element.scale) {
    return {
      id,
      label: element.label,
      type: 'escala',
      helpText: element.question,
      scaleMin: element.scale.min,
      scaleMax: element.scale.max,
      scaleMinLabel: element.scale.minLabel,
      scaleMaxLabel: element.scale.maxLabel,
    };
  }
  if (element.kind === 'opciones') {
    return { id, label: element.label, type: 'casillas', helpText: element.question, options: element.options ?? [] };
  }
  return { id, label: element.label, type: 'texto_largo', placeholder: element.question, helpText: element.hint };
}

/** Sección con los elementos de la guía de un modelo. */
export function noteGuideSection(model: NoteModelKey, previous = false): ClinicalSection {
  const guide = NOTE_GUIDES[model];
  return {
    id: noteGuideSectionId(model),
    title: previous ? `Guía ${guide.shortName} (modelo anterior)` : `Guía ${guide.shortName}`,
    description: guide.tagline,
    fields: guide.elements.map((element) => guideElementField(model, element)),
  };
}

/** Cierre común de toda nota guiada: técnicas aplicadas y chequeo rápido de riesgo. */
export function noteClosingSection(model: NoteModelKey | null, answers: ClinicalAnswers): ClinicalSection {
  const suggested = model ? NOTE_GUIDES[model].interventions : [];
  const selected = answers[TECHNIQUES_FIELD_ID];
  // Las técnicas marcadas con OTRO modelo se conservan como opción: cambiar de
  // modelo no debe ocultar lo que ya se registró.
  const extra = Array.isArray(selected) ? selected.filter((option) => !suggested.includes(option)) : [];
  return {
    id: CLOSING_SECTION_ID,
    title: 'Técnicas y riesgo',
    fields: [
      { id: TECHNIQUES_FIELD_ID, label: 'Técnicas aplicadas', type: 'casillas', options: [...suggested, ...extra] },
      { id: RISK_LEVEL_FIELD_ID, label: 'Nivel de riesgo', type: 'seleccion', options: RIESGO_NIVEL_OPTIONS },
      { id: RISK_DETAIL_FIELD_ID, label: 'Observaciones de riesgo (si aplica)', type: 'texto_largo' },
    ],
  };
}

/**
 * Secciones derivadas de una nota guiada, en orden de lectura: formato vigente,
 * guía del modelo vigente, lo escrito con formatos o modelos ANTERIORES (nunca se
 * oculta contenido al cambiar de eje) y el cierre común. Vacío si no es guiada.
 */
export function guidedNoteSections(note: GuidedNoteShape): ClinicalSection[] {
  if (!isGuidedNote(note)) return [];
  const format = note.noteFormat as NoteFormatKey;
  const model = note.modelKey ?? null;
  const sections: ClinicalSection[] = [];

  const formatSection = noteFormatSection(format);
  if (formatSection) sections.push(formatSection);
  if (model) sections.push(noteGuideSection(model));

  for (const key of NOTE_FORMAT_KEYS) {
    if (key === format || !hasAnswersUnder(note.answers, noteFormatSectionId(key))) continue;
    const previous = noteFormatSection(key, true);
    if (previous) sections.push(previous);
  }
  for (const key of NOTE_MODEL_KEYS) {
    if (key === model || !hasAnswersUnder(note.answers, noteGuideSectionId(key))) continue;
    sections.push(noteGuideSection(key, true));
  }

  sections.push(noteClosingSection(model, note.answers));
  return sections;
}

/**
 * TODAS las secciones de una sesión, guiada o clásica: formulario base de su
 * plantilla (entrevista inicial, seguimiento, crisis…), secciones guiadas y
 * bloques curados añadidos. Fuente única para editor, Documento, PDF e IA.
 */
export function sessionNoteSections(note: SessionNoteShape): ClinicalSection[] {
  const kind = sessionKindForTemplateId(note.templateId);
  const base = kind ? sessionTemplateForKind(kind).sections : [];
  return [...base, ...guidedNoteSections(note), ...(note.sections ?? [])];
}

/**
 * Texto corrido de una nota para quien solo lee `content` (IA, supervisión,
 * asistente). En una nota clásica devuelve su texto libre SIN CAMBIOS; en una
 * guiada añade los campos respondidos del formato, de la guía y del cierre.
 */
export function sessionNoteNarrative(note: GuidedNoteShape & { content: string }): string {
  if (!isGuidedNote(note)) return note.content;
  const blocks: string[] = [];
  const free = note.content.trim();
  if (free !== '') blocks.push(free);
  for (const section of guidedNoteSections(note)) {
    const lines = section.fields
      .map((field) => ({ label: field.label, value: flat(note.answers[field.id]) }))
      .filter((entry) => entry.value !== '')
      .map((entry) => `${entry.label}: ${entry.value}`);
    if (lines.length > 0) blocks.push([`${section.title}`, ...lines].join('\n'));
  }
  return blocks.join('\n\n');
}

/**
 * Resumen de una línea para listas (línea de tiempo, Inicio): solo lo ESCRITO,
 * sin títulos de apartado ni el cierre (técnicas y riesgo ya se muestran aparte).
 */
export function sessionNotePreview(note: GuidedNoteShape & { content: string }): string {
  if (!isGuidedNote(note)) return note.content;
  const parts: string[] = [];
  const free = note.content.trim();
  if (free !== '') parts.push(free);
  for (const section of guidedNoteSections(note)) {
    if (section.id === CLOSING_SECTION_ID) continue;
    for (const field of section.fields) {
      const value = flat(note.answers[field.id]);
      if (value !== '') parts.push(value);
    }
  }
  return parts.join(' · ');
}

/**
 * Etiqueta corta de una nota guiada para listas y documentos: «TCC · SOAP»,
 * «Sistémica · Libre»… `null` si la nota no es guiada.
 */
export function guidedNoteLabel(note: { modelKey?: NoteModelKey | null; noteFormat?: NoteFormatKey | null }): string | null {
  if (!isGuidedNote(note)) return null;
  const format = NOTE_FORMATS[note.noteFormat as NoteFormatKey].name;
  return note.modelKey ? `${NOTE_GUIDES[note.modelKey].shortName} · ${format}` : format;
}

/** ¿Hay algo escrito en la nota guiada (texto libre o algún campo)? */
export function guidedNoteHasContent(note: GuidedNoteShape & { content: string }): boolean {
  return sessionNoteNarrative(note).trim() !== '';
}
