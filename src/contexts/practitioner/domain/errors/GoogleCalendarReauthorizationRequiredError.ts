import { GoogleCalendarAccessError } from './GoogleCalendarAccessError';

/** Google ya no acepta el permiso guardado (caducó o se revocó): hay que volver a autorizar. */
export class GoogleCalendarReauthorizationRequiredError extends GoogleCalendarAccessError {
  public constructor() {
    super('El permiso de Google caducó o fue revocado. Vuelve a autorizar tu cuenta: es un solo paso.');
  }
}
