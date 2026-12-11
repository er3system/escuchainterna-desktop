import { DomainError } from '@/shared/domain/DomainError';

/** Solo las notas guiadas tienen modelo y formato que cambiar. */
export class NoteIsNotGuidedError extends DomainError {
  public constructor() {
    super('Esta sesión no es una nota guiada: conserva su estructura original.');
  }
}
