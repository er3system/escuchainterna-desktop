import { UUID } from '@haskou/value-objects';

export class SyncPersonalCalendarMessage {
  public readonly owner: UUID;

  /**
   * @param force `true` cuando la persona pulsa «Sincronizar ahora» o acaba de
   *   cambiar la agenda; `false` en las pasadas periódicas (respetan el intervalo mínimo).
   */
  public constructor(
    ownerUserId: string,
    public readonly force: boolean = false,
  ) {
    this.owner = new UUID(ownerUserId);
  }
}
