import type { NoteFormatKey } from '../noteFormats';
import type { NoteModelKey } from '../noteGuides';

/**
 * Preferencias del profesional para sus notas guiadas: modelo y formato con los
 * que abre una nota cuando el paciente aún no tiene uno recordado.
 */
export interface NotePreferences {
  defaultModel(): Promise<NoteModelKey | null>;
  defaultFormat(): Promise<NoteFormatKey | null>;
  rememberModel(modelKey: NoteModelKey): Promise<void>;
  rememberFormat(noteFormat: NoteFormatKey): Promise<void>;
}
