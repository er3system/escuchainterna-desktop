import { CloseWelcomeWalkthrough } from '../application/welcome-walkthrough/CloseWelcomeWalkthrough';
import { OfferWelcomeWalkthrough } from '../application/welcome-walkthrough/OfferWelcomeWalkthrough';
import { SqliteWelcomeWalkthroughRepository } from './persistence/SqliteWelcomeWalkthroughRepository';

export function createOfferWelcomeWalkthrough(): OfferWelcomeWalkthrough {
  return new OfferWelcomeWalkthrough(new SqliteWelcomeWalkthroughRepository());
}

export function createCloseWelcomeWalkthrough(): CloseWelcomeWalkthrough {
  return new CloseWelcomeWalkthrough(new SqliteWelcomeWalkthroughRepository());
}
