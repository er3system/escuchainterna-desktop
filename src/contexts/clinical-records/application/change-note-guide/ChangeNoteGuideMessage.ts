import { isNoteFormatKey, type NoteFormatKey } from '../../domain/noteFormats';
import { isNoteModelKey, type NoteModelKey } from '../../domain/noteGuides';
import { UnknownNoteGuideError } from '../../domain/errors/UnknownNoteGuideError';

/** Cambio del modelo terapéutico y/o del formato de registro de una nota guiada. */
export class ChangeNoteGuideMessage {
  private readonly noteIdValue: string;
  private readonly patientIdValue: string;
  private readonly modelKeyValue: NoteModelKey | null;
  private readonly noteFormatValue: NoteFormatKey | null;

  public constructor(input: { noteId: string; patientId: string; modelKey?: unknown; noteFormat?: unknown }) {
    if (!input.noteId || !input.patientId) throw new Error('Faltan datos para cambiar la guía de la nota.');
    this.noteIdValue = input.noteId;
    this.patientIdValue = input.patientId;
    const wantsModel = input.modelKey !== undefined && input.modelKey !== null;
    const wantsFormat = input.noteFormat !== undefined && input.noteFormat !== null;
    if (wantsModel && !isNoteModelKey(input.modelKey)) throw new UnknownNoteGuideError('modelo');
    if (wantsFormat && !isNoteFormatKey(input.noteFormat)) throw new UnknownNoteGuideError('formato');
    this.modelKeyValue = wantsModel ? (input.modelKey as NoteModelKey) : null;
    this.noteFormatValue = wantsFormat ? (input.noteFormat as NoteFormatKey) : null;
  }

  public noteId(): string {
    return this.noteIdValue;
  }

  public patientId(): string {
    return this.patientIdValue;
  }

  /** Modelo nuevo, o null si no se pidió cambiarlo. */
  public modelKey(): NoteModelKey | null {
    return this.modelKeyValue;
  }

  /** Formato nuevo, o null si no se pidió cambiarlo. */
  public noteFormat(): NoteFormatKey | null {
    return this.noteFormatValue;
  }
}
