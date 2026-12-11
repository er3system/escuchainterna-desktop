import { isNoteFormatKey, type NoteFormatKey } from '../../domain/noteFormats';
import { isNoteModelKey, type NoteModelKey } from '../../domain/noteGuides';
import { UnknownNoteGuideError } from '../../domain/errors/UnknownNoteGuideError';

/** Predeterminados del profesional para sus notas guiadas (uno o ambos ejes). */
export class SetNoteDefaultsMessage {
  private readonly modelKeyValue: NoteModelKey | null;
  private readonly noteFormatValue: NoteFormatKey | null;

  public constructor(input: { modelKey?: unknown; noteFormat?: unknown }) {
    const wantsModel = input.modelKey !== undefined && input.modelKey !== null;
    const wantsFormat = input.noteFormat !== undefined && input.noteFormat !== null;
    if (!wantsModel && !wantsFormat) throw new Error('Elige un modelo o un formato predeterminado.');
    if (wantsModel && !isNoteModelKey(input.modelKey)) throw new UnknownNoteGuideError('modelo');
    if (wantsFormat && !isNoteFormatKey(input.noteFormat)) throw new UnknownNoteGuideError('formato');
    this.modelKeyValue = wantsModel ? (input.modelKey as NoteModelKey) : null;
    this.noteFormatValue = wantsFormat ? (input.noteFormat as NoteFormatKey) : null;
  }

  public modelKey(): NoteModelKey | null {
    return this.modelKeyValue;
  }

  public noteFormat(): NoteFormatKey | null {
    return this.noteFormatValue;
  }
}
