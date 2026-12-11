import {
  ListDeletedPatients,
  type DeletedPatientListItem,
} from '@/contexts/patients/application/list-deleted-patients/ListDeletedPatients';
import { PurgeDeletedPatient } from '@/contexts/patients/application/purge-deleted-patient/PurgeDeletedPatient';
import { StoragePatientAttachmentDisposal } from '@/contexts/patients/infrastructure/files/StoragePatientAttachmentDisposal';
import { SqlitePatientTrash } from '@/contexts/patients/infrastructure/persistence/SqlitePatientTrash';

/**
 * La papelera del profesional, ya barrida: primero borra definitivamente lo que cumplió
 * su plazo (no hay un proceso en segundo plano; se hace al abrir Pacientes o la papelera)
 * y devuelve lo que queda. Si el barrido falla, la lista se muestra igual.
 */
export async function sweepPatientTrash(ownerUserId: string): Promise<DeletedPatientListItem[]> {
  const trash = new SqlitePatientTrash(ownerUserId, ownerUserId);
  try {
    await new PurgeDeletedPatient(trash, new StoragePatientAttachmentDisposal()).purgeExpired();
  } catch (error) {
    console.error('[papelera] No se pudo borrar lo vencido:', error instanceof Error ? error.message : error);
  }
  return new ListDeletedPatients(trash).list();
}
