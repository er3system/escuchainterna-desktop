import type { NotePreferences } from '../../domain/repositories/NotePreferences';
import type { SetNoteDefaultsMessage } from './SetNoteDefaultsMessage';

/** Guarda el modelo y/o el formato con los que el profesional abre sus notas. */
export class SetNoteDefaults {
  public constructor(private readonly preferences: NotePreferences) {}

  public async execute(message: SetNoteDefaultsMessage): Promise<void> {
    const modelKey = message.modelKey();
    const noteFormat = message.noteFormat();
    if (modelKey !== null) await this.preferences.rememberModel(modelKey);
    if (noteFormat !== null) await this.preferences.rememberFormat(noteFormat);
  }
}
