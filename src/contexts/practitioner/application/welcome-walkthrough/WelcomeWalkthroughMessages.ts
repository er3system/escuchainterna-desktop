import { UUID } from '@haskou/value-objects';
import type { WalkthroughAudience } from '../../domain/WelcomeWalkthrough';
import { WalkthroughOutcome } from '../../domain/value-objects/WalkthroughOutcome';

/** Alguien entra al programa: ¿hay que ofrecerle el recorrido? */
export class WalkthroughVisitMessage {
  public readonly user: UUID;
  public readonly audience: WalkthroughAudience;

  public constructor(userId: string, audience: WalkthroughAudience) {
    this.user = new UUID(userId);
    this.audience = audience;
  }
}

/** La persona terminó el recorrido o decidió saltarlo. */
export class CloseWalkthroughMessage {
  public readonly user: UUID;
  public readonly outcome: WalkthroughOutcome;

  public constructor(userId: string, outcome: string) {
    this.user = new UUID(userId);
    this.outcome = WalkthroughOutcome.create(outcome);
  }
}
