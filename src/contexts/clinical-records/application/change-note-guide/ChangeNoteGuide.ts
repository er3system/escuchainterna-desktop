import type { SessionNoteRepository } from '../../domain/repositories/SessionNoteRepository';
import { NoteIsNotGuidedError } from '../../domain/errors/NoteIsNotGuidedError';
import { SessionNoteNotFoundError } from '../../domain/errors/SessionNoteNotFoundError';
import type { ChangeNoteGuideMessage } from './ChangeNoteGuideMessage';

/**
 * Cambia el modelo y/o el formato de una nota guiada. Nada de lo escrito se
 * pierde: el contenido del modelo o formato anterior queda en la nota.
 */
export class ChangeNoteGuide {
  public constructor(private readonly notes: SessionNoteRepository) {}

  public async execute(message: ChangeNoteGuideMessage): Promise<void> {
    const note = await this.notes.findById(message.noteId());
    if (!note || !note.belongsTo(message.patientId())) {
      throw new SessionNoteNotFoundError(message.noteId());
    }
    if (!note.isGuided()) throw new NoteIsNotGuidedError();
    const modelKey = message.modelKey();
    const noteFormat = message.noteFormat();
    if (modelKey !== null) note.changeModel(modelKey);
    if (noteFormat !== null) note.changeFormat(noteFormat);
    await this.notes.save(note);
  }
}
