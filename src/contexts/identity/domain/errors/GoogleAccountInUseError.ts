/** La cuenta de Google ya abre otra cuenta de esta instalación. */
export class GoogleAccountInUseError extends Error {
  public constructor() {
    super('Esa cuenta de Google ya abre otra cuenta de esta PC.');
    this.name = 'GoogleAccountInUseError';
  }
}
