'use server';

import { revalidatePath } from 'next/cache';
import { CreatePatient } from '@/contexts/patients/application/create-patient/CreatePatient';
import { CreatePatientMessage } from '@/contexts/patients/application/create-patient/CreatePatientMessage';
import { ArchivePatient } from '@/contexts/patients/application/archive-patient/ArchivePatient';
import {
  ImportPatientsFromCsv,
  type ImportPatientsResult,
} from '@/contexts/patients/application/import-patients-from-csv/ImportPatientsFromCsv';
import { SqlitePatientRepository } from '@/contexts/patients/infrastructure/persistence/SqlitePatientRepository';
import { SqlitePatientAssignmentRepository } from '@/contexts/patients/infrastructure/persistence/SqlitePatientAssignmentRepository';
import { AssignPatient } from '@/contexts/patients/application/assign-patient/AssignPatient';
import { SqlitePatientDirectory } from '@/contexts/clinical-records/infrastructure/persistence/SqlitePatientDirectory';
import { SqlitePatientNoteRepository } from '@/contexts/clinical-records/infrastructure/persistence/SqlitePatientNoteRepository';
import { createIdentityUseCases } from '@/contexts/identity/infrastructure/createIdentityUseCases';
import { SqliteSupervisorReader } from '@/contexts/identity/infrastructure/persistence/SqliteSupervisorReader';
import { getDatabaseAdapter } from '@/shared/infrastructure/persistence/SqliteAdapter';
import {
  requireClinicalRecordAccessUserId,
  requireClinicalRecordWriteAccess,
  requirePatientOperationalAccessContext,
} from '@/shared/infrastructure/auth/dataOwner';
import { revokeAllSharesOfPatient } from '@/shared/infrastructure/auth/patientShares';
import { logPatientLifecycle } from '@/shared/infrastructure/audit/recordAccessLog';
import { isDesktopEdition } from '@/shared/infrastructure/config/desktopEdition';
import { DomainError } from '@/shared/domain/DomainError';
import { DeletePatient } from '@/contexts/patients/application/delete-patient/DeletePatient';
import { DeletePatientMessage } from '@/contexts/patients/application/delete-patient/DeletePatientMessage';
import {
  GetPatientDeletionSummary,
  type PatientDeletionSummary,
} from '@/contexts/patients/application/get-patient-deletion-summary/GetPatientDeletionSummary';
import { SqlitePatientTrash } from '@/contexts/patients/infrastructure/persistence/SqlitePatientTrash';

/** Campos crudos del formulario de alta (el cliente conserva los valores para confirmar). */
export interface CreatePatientFormInput {
  nombre: string;
  correo: string;
  telefono: string;
  lada: string;
  fechaNacimiento: string;
  genero: string;
  motivoConsulta: string;
  fechaInicioTerapia: string;
  contactoEmergencia: string;
  telefonoEmergencia: string;
  ladaEmergencia: string;
  notas: string;
  etiquetas: string;
  documentoTipo: string;
  documentoNumero: string;
  /** Representante legal (acudiente): nombre, parentesco y documento. Obligatorio para menores. */
  representanteNombre: string;
  representanteParentesco: string;
  representanteDocumento: string;
  /** §5.6: confirma crear pese a un documento duplicado (no bloquea). */
  confirmDuplicate?: boolean;
}

export interface CreatePatientResult {
  ok: boolean;
  patientId?: string;
  patientName?: string;
  error?: string;
  duplicateWarning?: string;
}

export async function createPatientAction(input: CreatePatientFormInput): Promise<CreatePatientResult> {
  const { sessionUserId, ownerUserId, isAssistant } = await requirePatientOperationalAccessContext();
  const nombre = input.nombre.trim();
  const documentNumber = isAssistant ? '' : input.documentoNumero.trim();

  // Propiedad institucional (§1): si el DUEÑO (el tratante, no quien opera) pertenece
  // a una organización con propiedad de expedientes, el paciente nace bajo la org con
  // su asignación de tratante+supervisor. En cuentas individuales nada cambia.
  const ownerContext = await createIdentityUseCases().getSessionContext.get(ownerUserId);
  const institutionalOrgId =
    ownerContext?.organization && ownerContext.organization.patientOwnership === 'institucion'
      ? ownerContext.organization.id
      : null;

  let createdId = '';
  try {
    // Dedupe-avisa (§5.6): avisa (no bloquea) si ya existe ese documento del dueño.
    if (documentNumber && !input.confirmDuplicate) {
      const duplicate = await new SqlitePatientDirectory(ownerUserId).findDuplicateByDocument(documentNumber);
      if (duplicate) {
        return {
          ok: false,
          duplicateWarning: `Ya existe un paciente con este documento: ${duplicate.fullName}. Si es otra persona, confirma para crear de todos modos.`,
        };
      }
    }
    const message = new CreatePatientMessage({
      fullName: nombre,
      email: input.correo.trim(),
      phone: input.telefono.trim(),
      phoneCountryCode: input.lada.trim() || undefined,
      birthDate: isAssistant ? null : input.fechaNacimiento.trim() || null,
      gender: isAssistant ? '' : input.genero.trim(),
      consultationReason: isAssistant ? '' : input.motivoConsulta.trim(),
      therapyStartDate: isAssistant ? null : input.fechaInicioTerapia.trim() || null,
      emergencyContactName: input.contactoEmergencia.trim(),
      emergencyContactPhone: input.telefonoEmergencia.trim(),
      emergencyPhoneCountryCode: input.ladaEmergencia.trim() || undefined,
      // La nota del alta va a la bitácora privada (abajo), no al campo vestigial.
      notes: '',
      tags: isAssistant
        ? []
        : input.etiquetas
            .split(',')
            .map((tag) => tag.trim())
            .filter((tag) => tag.length > 0),
      documentType: isAssistant ? '' : input.documentoTipo.trim(),
      documentNumber,
      guardianName: isAssistant ? '' : input.representanteNombre.trim(),
      guardianRelationship: isAssistant ? '' : input.representanteParentesco.trim(),
      guardianDocument: isAssistant ? '' : input.representanteDocumento.trim(),
      organizationId: institutionalOrgId,
    });
    const create = () => new CreatePatient(new SqlitePatientRepository(ownerUserId)).create(message);
    const notaInicial = isAssistant ? '' : input.notas.trim();
    // Resuelto FUERA de la transacción (lectura ad-hoc, no es repo de patients).

    // Sede por defecto (Modo Sedes): si el TRATANTE pertenece a un consultorio (sede),
    // el paciente nace "Tratado en" esa sede. Lectura CRUDA de la membresía (no
    // memberConsultorio, que devuelve null en modo compartido —que es justo cuando se
    // muestra la sede—). Inerte en modo aislado; queda como default si luego se activan
    // las Sedes. Editable después desde la ficha.
    const homeConsultorio = (await getDatabaseAdapter().queryRow(
      `SELECT m.consultorio_id AS consultorio_id FROM organization_memberships m WHERE m.user_id = ? LIMIT 1`,
      [ownerUserId],
    )) as { consultorio_id: string | null } | null;
    const homeConsultorioId = homeConsultorio?.consultorio_id ?? null;

    // Atómico (revisión adversarial): paciente + asignación institucional + nota inicial
    // se crean juntos o nada. Antes la nota iba fuera de la transacción: un fallo al
    // insertarla devolvía {ok:false} con el paciente YA creado → riesgo de duplicado al
    // reintentar. Capa de acceso (§1.3): tratante = dueño; supervisor = supervisor activo.
    let newPatientId = '';
    await getDatabaseAdapter().transaction(async () => {
      newPatientId = await create();
      if (homeConsultorioId) {
        await getDatabaseAdapter().execute(
          'UPDATE patients SET consultorio_id = ? WHERE id = ? AND owner_user_id = ?',
          [homeConsultorioId, newPatientId, ownerUserId],
        );
      }
      if (institutionalOrgId) {
        const orgId = institutionalOrgId;
        const supervisor = await new SqliteSupervisorReader().findActiveSupervisor(ownerUserId, orgId);
        await new AssignPatient(new SqlitePatientAssignmentRepository(orgId)).execute({
          patientId: newPatientId,
          organizationId: orgId,
          tratanteUserId: ownerUserId,
          supervisorUserId: supervisor,
          assignedBy: sessionUserId,
          reason: 'alta',
        });
      }
      // La nota escrita en el alta arranca la bitácora privada del paciente
      // (SqlitePatientNoteRepository es de clinical-records, ahora ASYNC: se await).
      if (notaInicial) await new SqlitePatientNoteRepository(ownerUserId).add(newPatientId, notaInicial);
    });
    createdId = newPatientId;
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : 'No se pudo crear al paciente.' };
  }
  revalidatePath('/pacientes');
  return { ok: true, patientId: createdId, patientName: nombre };
}

async function archiveOwnPatient(ownerUserId: string, patientId: string): Promise<void> {
  await new ArchivePatient(new SqlitePatientRepository(ownerUserId)).archive(patientId);
  // Al sacar al paciente de la consulta, revoca los compartidos de lectura vivos
  // (igual que deletePatientAction): un colega no debe seguir viéndolo archivado.
  await revokeAllSharesOfPatient(patientId, ownerUserId);
  await logPatientLifecycle(ownerUserId, patientId, 'paciente_archivado');
  revalidatePath('/pacientes');
}

async function reactivateOwnPatient(ownerUserId: string, patientId: string): Promise<void> {
  await new ArchivePatient(new SqlitePatientRepository(ownerUserId)).restore(patientId);
  await logPatientLifecycle(ownerUserId, patientId, 'paciente_reactivado');
  revalidatePath('/pacientes');
}

export async function archivePatientAction(patientId: string): Promise<void> {
  await archiveOwnPatient(await requireClinicalRecordWriteAccess(patientId), patientId);
}

export async function restorePatientAction(patientId: string): Promise<void> {
  await reactivateOwnPatient(await requireClinicalRecordWriteAccess(patientId), patientId);
}

// ---------------------------------------------------------------------------
// Menú de acciones de la lista y eliminación (programa de PC)
// ---------------------------------------------------------------------------

export interface PatientActionResult {
  ok: boolean;
  error?: string;
}

const DELETION_ONLY_ON_DESKTOP = 'Eliminar pacientes solo está disponible en el programa de PC.';

function failure(error: unknown, fallback: string): { ok: false; error: string } {
  return { ok: false, error: error instanceof DomainError ? error.message : fallback };
}

/**
 * El profesional dueño del paciente, o el motivo por el que no puede tocarlo. Una
 * redirección de sesión (no es un error de dominio) sigue su curso.
 */
async function ownerOfPatient(patientId: string): Promise<{ ownerUserId: string } | { ok: false; error: string }> {
  try {
    return { ownerUserId: await requireClinicalRecordWriteAccess(patientId) };
  } catch (error) {
    if (error instanceof DomainError) return failure(error, 'No puedes modificar a este paciente.');
    throw error;
  }
}

/** Archivar desde el menú de la fila: mismo caso de uso, con el resultado a la vista. */
export async function archivePatientFromMenuAction(patientId: string): Promise<PatientActionResult> {
  const access = await ownerOfPatient(patientId);
  if (!('ownerUserId' in access)) return access;
  try {
    await archiveOwnPatient(access.ownerUserId, patientId);
    return { ok: true };
  } catch (error) {
    return failure(error, 'No se pudo archivar al paciente.');
  }
}

export async function reactivatePatientFromMenuAction(patientId: string): Promise<PatientActionResult> {
  const access = await ownerOfPatient(patientId);
  if (!('ownerUserId' in access)) return access;
  try {
    await reactivateOwnPatient(access.ownerUserId, patientId);
    return { ok: true };
  } catch (error) {
    return failure(error, 'No se pudo reactivar al paciente.');
  }
}

export type PatientDeletionSummaryResult =
  | { ok: true; summary: PatientDeletionSummary }
  | { ok: false; error: string };

/** Lo que el diálogo de eliminación enseña antes de pedir la confirmación. */
export async function getPatientDeletionSummaryAction(patientId: string): Promise<PatientDeletionSummaryResult> {
  const access = await ownerOfPatient(patientId);
  if (!('ownerUserId' in access)) return access;
  if (!isDesktopEdition()) return { ok: false, error: DELETION_ONLY_ON_DESKTOP };
  try {
    const summary = await new GetPatientDeletionSummary(
      new SqlitePatientRepository(access.ownerUserId),
      new SqlitePatientTrash(access.ownerUserId, access.ownerUserId),
    ).get(patientId);
    return { ok: true, summary };
  } catch (error) {
    return failure(error, 'No se pudo preparar la eliminación.');
  }
}

/**
 * Elimina al paciente: él y todo lo suyo pasan a la papelera. El nombre escrito se
 * comprueba AQUÍ, en el servidor; el diálogo solo evita el viaje cuando no coincide.
 */
export async function movePatientToTrashAction(
  patientId: string,
  typedName: string,
): Promise<PatientActionResult> {
  const access = await ownerOfPatient(patientId);
  if (!('ownerUserId' in access)) return access;
  if (!isDesktopEdition()) return { ok: false, error: DELETION_ONLY_ON_DESKTOP };
  try {
    await new DeletePatient(
      new SqlitePatientRepository(access.ownerUserId),
      new SqlitePatientTrash(access.ownerUserId, access.ownerUserId),
    ).delete(new DeletePatientMessage(patientId, typedName));
  } catch (error) {
    return failure(error, 'No se pudo eliminar al paciente. No se borró nada.');
  }
  // Sus citas, cobros y avisos salen de todas las pantallas.
  revalidatePath('/', 'layout');
  return { ok: true };
}

export async function importPatientsAction(csvContent: string): Promise<ImportPatientsResult> {
  const ownerUserId = await requireClinicalRecordAccessUserId();
  const result = await new ImportPatientsFromCsv(
    new SqlitePatientRepository(ownerUserId),
  ).importFromContent(csvContent);
  if (result.importados > 0) revalidatePath('/pacientes');
  return result;
}
