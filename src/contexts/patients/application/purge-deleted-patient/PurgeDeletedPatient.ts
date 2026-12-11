import type { PatientAttachmentDisposal } from '../../domain/PatientAttachmentDisposal';
import { DeletedPatientNotFoundError } from '../../domain/errors/DeletedPatientNotFoundError';
import type { PatientTrash } from '../../domain/repositories/PatientTrash';
import type { PurgeDeletedPatientMessage } from './PurgeDeletedPatientMessage';

export interface PatientPurgeResult {
  /** Archivos adjuntos que no se pudieron retirar del almacenamiento (0 = no queda nada). */
  filesLeft: number;
}

/**
 * Borra DEFINITIVAMENTE lo que hay en la papelera: a mano (escribiendo el nombre) o al
 * vencer el plazo. Primero se confirma el borrado en la base de datos y solo después se
 * retiran los archivos: si algo falla a medias, nunca queda un expediente sin sus adjuntos.
 */
export class PurgeDeletedPatient {
  public constructor(
    private readonly trash: PatientTrash,
    private readonly attachments: PatientAttachmentDisposal,
  ) {}

  public async purge(message: PurgeDeletedPatientMessage): Promise<PatientPurgeResult> {
    const deleted = await this.trash.find(message.patientId);
    if (!deleted) throw new DeletedPatientNotFoundError();
    message.confirmation.assertConfirms(deleted.name());

    const files = await this.trash.purge(message.patientId, message.requestedAt, 'manual');
    return { filesLeft: await this.attachments.discard(message.patientId, files) };
  }

  /** Borra lo que ya cumplió su plazo en la papelera. Devuelve cuántos pacientes eran. */
  public async purgeExpired(now: Date = new Date()): Promise<number> {
    let purged = 0;
    for (const deleted of await this.trash.list()) {
      if (!deleted.isExpired(now)) continue;
      const files = await this.trash.purge(deleted.id(), now, 'plazo');
      await this.attachments.discard(deleted.id(), files);
      purged += 1;
    }
    return purged;
  }
}
