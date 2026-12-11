import type { UUID } from '@haskou/value-objects';
import type { WelcomeWalkthrough } from '../WelcomeWalkthrough';

/** Constancia, por cuenta, de si el recorrido de bienvenida ya se cerró. */
export interface WelcomeWalkthroughRepository {
  find(user: UUID): Promise<WelcomeWalkthrough>;
  save(user: UUID, walkthrough: WelcomeWalkthrough): Promise<void>;
}
