/**
 * Qué acciones ofrece el menú «⋯» de un paciente en la lista. Módulo PURO: decide el
 * contenido del menú; dibujarlo y ejecutarlo es cosa de `PatientRowMenu`.
 */
export type PatientRowActionKey = 'abrir' | 'editar' | 'agendar' | 'archivar' | 'reactivar' | 'eliminar';

export interface PatientRowAction {
  key: PatientRowActionKey;
  label: string;
  /** Las acciones que solo llevan a otra pantalla. */
  href?: string;
  /** Lo que no se deshace con un clic va aparte y en rojo. */
  destructive?: boolean;
}

export interface PatientRowViewer {
  /** El profesional dueño de la consulta (un asistente no archiva ni elimina). */
  canManagePatients: boolean;
  /** Eliminar existe solo donde hay papelera: el programa de PC. */
  canDeletePatients: boolean;
}

export function patientRowActions(
  patient: { id: string; archived: boolean },
  viewer: PatientRowViewer,
): PatientRowAction[] {
  const actions: PatientRowAction[] = [{ key: 'abrir', label: 'Abrir ficha', href: `/pacientes/${patient.id}` }];

  if (!patient.archived) {
    actions.push(
      { key: 'editar', label: 'Editar datos', href: `/pacientes/${patient.id}?editar=1` },
      { key: 'agendar', label: 'Agendar cita', href: `/agenda?paciente=${encodeURIComponent(patient.id)}` },
    );
  }
  if (viewer.canManagePatients) {
    actions.push(
      patient.archived ? { key: 'reactivar', label: 'Reactivar' } : { key: 'archivar', label: 'Archivar' },
    );
    if (viewer.canDeletePatients) actions.push({ key: 'eliminar', label: 'Eliminar…', destructive: true });
  }
  return actions;
}
