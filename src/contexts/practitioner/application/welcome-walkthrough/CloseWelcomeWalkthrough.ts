import type { WelcomeWalkthroughRepository } from '../../domain/repositories/WelcomeWalkthroughRepository';
import type { CloseWalkthroughMessage } from './WelcomeWalkthroughMessages';

export class CloseWelcomeWalkthrough {
  public constructor(private readonly walkthroughs: WelcomeWalkthroughRepository) {}

  public async close(message: CloseWalkthroughMessage): Promise<void> {
    const walkthrough = await this.walkthroughs.find(message.user);
    await this.walkthroughs.save(message.user, walkthrough.close(message.outcome));
  }
}
