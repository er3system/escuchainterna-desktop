import type { SessionNoteRepository } from '../../domain/repositories/SessionNoteRepository';
import { SessionNoteNotFoundError } from '../../domain/errors/SessionNoteNotFoundError';

/**
 * Termina una nota guiada (deja de ser borrador) o la devuelve a borrador para
 * retomarla más tarde. Terminar NO la sella: la nota sigue siendo editable.
 */
export class FinishGuidedNote {
  public constructor(private readonly notes: SessionNoteRepository) {}

  public async execute(noteId: string, patientId: string, finished: boolean): Promise<void> {
    const note = await this.notes.findById(noteId);
    if (!note || !note.belongsTo(patientId)) throw new SessionNoteNotFoundError(noteId);
    if (finished) note.finish();
    else note.reopenAsDraft();
    await this.notes.save(note);
  }
}
