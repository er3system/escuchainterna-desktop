import { UUID } from '@haskou/value-objects';
import { CalendarFeedAddress } from '../../domain/value-objects/CalendarFeedAddress';

export class ConnectCalendarFeedMessage {
  public readonly owner: UUID;
  public readonly address: CalendarFeedAddress;

  public constructor(ownerUserId: string, address: string) {
    this.owner = new UUID(ownerUserId);
    this.address = CalendarFeedAddress.create(address);
  }
}
