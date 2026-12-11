/**
 * Retira del almacenamiento los archivos adjuntos de un paciente borrado definitivamente.
 * Devuelve cuántos no se pudieron retirar (0 = no queda nada suyo en disco).
 */
export interface PatientAttachmentDisposal {
  discard(patientId: string, storedPaths: readonly string[]): Promise<number>;
}
