import type { ClinicalAnswers } from '../../domain/ClinicalRecord';
import { SaveSessionAnswersMessage } from '../save-session-answers/SaveSessionAnswersMessage';

/** Autoguardado de una nota guiada: título, texto libre y campos cambiados. */
export class SaveGuidedNoteMessage {
  private readonly noteIdValue: string;
  private readonly patientIdValue: string;
  private readonly titleValue: string;
  private readonly contentValue: string;
  private readonly answersValue: ClinicalAnswers;

  public constructor(input: {
    noteId: string;
    patientId: string;
    title: unknown;
    content: unknown;
    answers: unknown;
  }) {
    if (!input.noteId || !input.patientId) throw new Error('Faltan datos para guardar la nota de sesión.');
    this.noteIdValue = input.noteId;
    this.patientIdValue = input.patientId;
    this.titleValue = typeof input.title === 'string' ? input.title : '';
    this.contentValue = typeof input.content === 'string' ? input.content : '';
    // Misma conversión de respuestas que el formulario de sesión: una sola regla.
    this.answersValue = new SaveSessionAnswersMessage({
      noteId: input.noteId,
      patientId: input.patientId,
      answers: input.answers,
    }).answers();
  }

  public noteId(): string {
    return this.noteIdValue;
  }

  public patientId(): string {
    return this.patientIdValue;
  }

  public title(): string {
    return this.titleValue;
  }

  public content(): string {
    return this.contentValue;
  }

  public answers(): ClinicalAnswers {
    return this.answersValue;
  }
}
