import type { SessionNoteRepository } from '../../domain/repositories/SessionNoteRepository';
import { SessionNoteNotFoundError } from '../../domain/errors/SessionNoteNotFoundError';
import type { SaveGuidedNoteMessage } from './SaveGuidedNoteMessage';

/**
 * Guarda de una vez lo que el profesional va escribiendo en la nota guiada
 * (título, texto libre y los campos que cambiaron). Las respuestas se FUNDEN:
 * los campos que no viajan en el mensaje no se tocan.
 */
export class SaveGuidedNote {
  public constructor(private readonly notes: SessionNoteRepository) {}

  public async execute(message: SaveGuidedNoteMessage): Promise<{ savedAt: string }> {
    const note = await this.notes.findById(message.noteId());
    if (!note || !note.belongsTo(message.patientId())) {
      throw new SessionNoteNotFoundError(message.noteId());
    }
    note.edit(message.title(), message.content());
    note.mergeAnswers(message.answers());
    await this.notes.save(note);
    return { savedAt: note.toPrimitives().updatedAt };
  }
}
