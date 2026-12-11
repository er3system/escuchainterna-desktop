import type { WelcomeWalkthroughRepository } from '../../domain/repositories/WelcomeWalkthroughRepository';
import type { WalkthroughVisitMessage } from './WelcomeWalkthroughMessages';

export class OfferWelcomeWalkthrough {
  public constructor(private readonly walkthroughs: WelcomeWalkthroughRepository) {}

  /** true ⇒ a esta persona se le abre el recorrido sin que lo pida. */
  public async opensOnItsOwn(message: WalkthroughVisitMessage): Promise<boolean> {
    // Fuera del programa de PC ni se consulta: la edición web no tiene recorrido.
    if (!message.audience.desktopEdition) return false;
    return (await this.walkthroughs.find(message.user)).opensOnItsOwnFor(message.audience);
  }
}
