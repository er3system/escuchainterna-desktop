import type { WalkthroughOutcome } from './value-objects/WalkthroughOutcome';

/** Lo que el recorrido necesita saber de quien abre el programa para decidir si se ofrece solo. */
export interface WalkthroughAudience {
  /** Edición de escritorio: el recorrido es del programa de PC. */
  desktopEdition: boolean;
  /** Es titular de la consulta (no recepción, asistente ni supervisión). */
  ownsConsultation: boolean;
  /** Ya dejó configurada su consulta (terminó los primeros datos). */
  consultationConfigured: boolean;
}

/**
 * Recorrido de bienvenida del programa de PC. Se ofrece solo una vez, a quien estrena su
 * consulta; quien ya trabaja con ella no lo ve salvo que lo abra a propósito. Cerrarlo
 * (terminado o saltado) deja constancia para no volver a ofrecerlo.
 */
export class WelcomeWalkthrough {
  private constructor(private readonly outcome: WalkthroughOutcome | null) {}

  public static notOffered(): WelcomeWalkthrough {
    return new WelcomeWalkthrough(null);
  }

  public static closedWith(outcome: WalkthroughOutcome): WelcomeWalkthrough {
    return new WelcomeWalkthrough(outcome);
  }

  public opensOnItsOwnFor(audience: WalkthroughAudience): boolean {
    return audience.desktopEdition && audience.ownsConsultation && !audience.consultationConfigured && this.outcome === null;
  }

  public close(outcome: WalkthroughOutcome): WelcomeWalkthrough {
    return new WelcomeWalkthrough(outcome);
  }

  /** Para la persistencia: `null` mientras nunca se cerró. */
  public toPrimitives(): string | null {
    return this.outcome?.toPrimitives() ?? null;
  }
}
