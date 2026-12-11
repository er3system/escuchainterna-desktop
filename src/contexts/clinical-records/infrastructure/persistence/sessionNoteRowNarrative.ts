import { decryptField } from '@/shared/infrastructure/crypto/FieldEncryption';
import type { ClinicalAnswers } from '../../domain/ClinicalRecord';
import { sessionNoteNarrative } from '../../domain/guidedNote';
import { isNoteFormatKey } from '../../domain/noteFormats';
import { isNoteModelKey } from '../../domain/noteGuides';

/**
 * Columnas de `session_notes` que hacen falta para leer una nota como texto.
 * Los lectores de solo lectura (supervisión, asistente, resumen de caso) leían
 * solo `content`; una nota guiada guarda casi todo en `answers_json`, así que
 * deben pedir también estas columnas y componer el texto con
 * `sessionNoteRowNarrative`.
 */
export const SESSION_NOTE_NARRATIVE_COLUMNS = 'content, answers_json, model_key, note_format';

export interface SessionNoteNarrativeRow {
  content: string;
  answers_json: string | null;
  model_key: string | null;
  note_format: string | null;
}

function parseAnswers(raw: string | null): ClinicalAnswers {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(decryptField(raw)) as unknown;
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? (parsed as ClinicalAnswers) : {};
  } catch {
    return {};
  }
}

/**
 * Texto completo de una nota a partir de su fila: descifra el contenido y, si es
 * una nota guiada, añade los campos respondidos del formato, la guía del modelo y
 * el cierre. Una nota clásica devuelve su texto libre SIN CAMBIOS.
 */
export function sessionNoteRowNarrative(row: SessionNoteNarrativeRow): string {
  const content = decryptField(row.content);
  if (!isNoteFormatKey(row.note_format)) return content;
  return sessionNoteNarrative({
    content,
    answers: parseAnswers(row.answers_json),
    modelKey: isNoteModelKey(row.model_key) ? row.model_key : null,
    noteFormat: row.note_format,
  });
}
