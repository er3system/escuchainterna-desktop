'use server';

import { revalidatePath } from 'next/cache';
import { DomainError } from '@/shared/domain/DomainError';
import { requireClinicalRecordAccessUserId } from '@/shared/infrastructure/auth/dataOwner';
import { isDesktopEdition } from '@/shared/infrastructure/config/desktopEdition';
import { PurgeDeletedPatient } from '@/contexts/patients/application/purge-deleted-patient/PurgeDeletedPatient';
import { PurgeDeletedPatientMessage } from '@/contexts/patients/application/purge-deleted-patient/PurgeDeletedPatientMessage';
import { RecoverDeletedPatient } from '@/contexts/patients/application/recover-deleted-patient/RecoverDeletedPatient';
import type { PatientRecoveryOutcome } from '@/contexts/patients/domain/repositories/PatientTrash';
import { StoragePatientAttachmentDisposal } from '@/contexts/patients/infrastructure/files/StoragePatientAttachmentDisposal';
import { SqlitePatientTrash } from '@/contexts/patients/infrastructure/persistence/SqlitePatientTrash';

const ONLY_ON_DESKTOP = 'La papelera de pacientes solo existe en el programa de PC.';

function reason(error: unknown, fallback: string): string {
  return error instanceof DomainError ? error.message : fallback;
}

export interface RecoverDeletedPatientResult {
  ok: boolean;
  error?: string;
  outcome?: PatientRecoveryOutcome;
}

/** Devuelve a la consulta a un paciente de la papelera. Solo el profesional, y solo lo suyo. */
export async function recoverDeletedPatientAction(patientId: string): Promise<RecoverDeletedPatientResult> {
  const ownerUserId = await requireClinicalRecordAccessUserId();
  if (!isDesktopEdition()) return { ok: false, error: ONLY_ON_DESKTOP };
  try {
    const outcome = await new RecoverDeletedPatient(new SqlitePatientTrash(ownerUserId, ownerUserId)).recover(
      patientId,
    );
    revalidatePath('/', 'layout');
    return { ok: true, outcome };
  } catch (error) {
    return { ok: false, error: reason(error, 'No se pudo recuperar al paciente. Sigue en la papelera.') };
  }
}

export interface PurgeDeletedPatientResult {
  ok: boolean;
  error?: string;
  /** Archivos que no se pudieron retirar del disco (0 = no queda nada). */
  filesLeft?: number;
}

/** Borra DEFINITIVAMENTE a un paciente de la papelera, escribiendo su nombre. */
export async function purgeDeletedPatientAction(
  patientId: string,
  typedName: string,
): Promise<PurgeDeletedPatientResult> {
  const ownerUserId = await requireClinicalRecordAccessUserId();
  if (!isDesktopEdition()) return { ok: false, error: ONLY_ON_DESKTOP };
  try {
    const result = await new PurgeDeletedPatient(
      new SqlitePatientTrash(ownerUserId, ownerUserId),
      new StoragePatientAttachmentDisposal(),
    ).purge(new PurgeDeletedPatientMessage(patientId, typedName));
    revalidatePath('/pacientes', 'layout');
    return { ok: true, filesLeft: result.filesLeft };
  } catch (error) {
    return { ok: false, error: reason(error, 'No se pudo eliminar definitivamente. Sigue en la papelera.') };
  }
}
