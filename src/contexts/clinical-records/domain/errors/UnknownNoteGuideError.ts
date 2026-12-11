import { DomainError } from '@/shared/domain/DomainError';

/** El modelo terapéutico o el formato de registro no existe en el catálogo. */
export class UnknownNoteGuideError extends DomainError {
  public constructor(kind: 'modelo' | 'formato') {
    super(
      kind === 'modelo'
        ? 'El modelo terapéutico elegido no existe.'
        : 'El formato de registro elegido no existe.',
    );
  }
}
