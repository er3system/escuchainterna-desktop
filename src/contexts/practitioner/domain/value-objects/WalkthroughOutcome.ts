import { InvalidWalkthroughOutcomeError } from '../errors/InvalidWalkthroughOutcomeError';

const OUTCOMES = ['completado', 'omitido'] as const;
type WalkthroughOutcomeValue = (typeof OUTCOMES)[number];

/** Cómo terminó el recorrido de bienvenida: se hizo entero o se saltó. */
export class WalkthroughOutcome {
  private constructor(private readonly value: WalkthroughOutcomeValue) {}

  public static create(value: string): WalkthroughOutcome {
    const outcome = OUTCOMES.find((candidate) => candidate === value);
    if (!outcome) throw new InvalidWalkthroughOutcomeError();
    return new WalkthroughOutcome(outcome);
  }

  public static completed(): WalkthroughOutcome {
    return new WalkthroughOutcome('completado');
  }

  public static skipped(): WalkthroughOutcome {
    return new WalkthroughOutcome('omitido');
  }

  public wasSkipped(): boolean {
    return this.value === 'omitido';
  }

  public toPrimitives(): string {
    return this.value;
  }
}
