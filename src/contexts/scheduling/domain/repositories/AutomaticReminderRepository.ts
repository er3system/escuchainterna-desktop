/**
 * Envío automático de recordatorios por correo (programa de PC): si está autorizado y a qué
 * citas les toca. Solo devuelve pacientes que tienen correo y aceptan recordatorios por correo.
 */
export interface AutomaticReminderRepository {
  /** Fecha ISO desde la que está activado; `null` si está apagado. */
  enabledSince(): Promise<string | null>;
  /** Activa (conservando la fecha si ya lo estaba) o apaga el envío automático. */
  setEnabled(enabled: boolean, now: Date): Promise<void>;
  /** Citas que empiezan dentro de la ventana y de las que no salió ningún correo desde que se abrió. */
  sessionsToRemind(now: Date, hoursBefore: number): Promise<string[]>;
  /** Sesiones realizadas y sin pagar, terminadas entre las dos fechas y aún sin recordatorio de pago. */
  paymentsToRemind(endedFrom: string, endedUntil: string): Promise<string[]>;
}
