/**
 * Lo que cuelga de un paciente, en cantidades: es lo que se le enseña a la persona antes de
 * eliminarlo y lo que se guarda junto a la papelera. Módulo PURO (sin dependencias de Node):
 * lo pueden importar los client components.
 */
export interface PatientRecordContents {
  /** Citas de cualquier estado (con ellas se van sus cobros). */
  appointments: number;
  /** Citas futuras sin cancelar: dejarán de aparecer en la agenda. */
  upcomingAppointments: number;
  /** Citas con cobro registrado: dejarán de contar en Cobros. */
  paidAppointments: number;
  /** Notas de sesión, incluidas las individuales dentro de un caso de pareja o familia. */
  sessionNotes: number;
  clinicalRecords: number;
  diagnoses: number;
  assessments: number;
  privateNotes: number;
  /** Archivos adjuntos guardados en disco. */
  files: number;
  reports: number;
  /** Consentimientos emitidos, firmados o recibidos. */
  consents: number;
  familyMaps: number;
  /** Casos de pareja o familia en los que participa. */
  relationalCases: number;
  receipts: number;
  /** Mensajes y correos registrados para este paciente. */
  messages: number;
  reminders: number;
  assistantConversations: number;
}

export const EMPTY_PATIENT_RECORD_CONTENTS: PatientRecordContents = {
  appointments: 0,
  upcomingAppointments: 0,
  paidAppointments: 0,
  sessionNotes: 0,
  clinicalRecords: 0,
  diagnoses: 0,
  assessments: 0,
  privateNotes: 0,
  files: 0,
  reports: 0,
  consents: 0,
  familyMaps: 0,
  relationalCases: 0,
  receipts: 0,
  messages: 0,
  reminders: 0,
  assistantConversations: 0,
};

function counted(amount: number, singular: string, plural: string): string {
  return `${amount} ${amount === 1 ? singular : plural}`;
}

/**
 * Renglones legibles de lo que se borra, sin los que están en cero. La ficha con los datos
 * personales va siempre: es lo único que todo paciente tiene.
 */
export function describePatientRecordContents(contents: PatientRecordContents): string[] {
  const lines = ['La ficha con sus datos personales y de contacto'];
  const add = (amount: number, text: string) => {
    if (amount > 0) lines.push(text);
  };

  if (contents.appointments > 0) {
    const details: string[] = [];
    if (contents.upcomingAppointments > 0) {
      details.push(counted(contents.upcomingAppointments, 'futura que sale de la agenda', 'futuras que salen de la agenda'));
    }
    if (contents.paidAppointments > 0) {
      details.push(counted(contents.paidAppointments, 'cobrada que deja de contar en Cobros', 'cobradas que dejan de contar en Cobros'));
    }
    lines.push(
      `${counted(contents.appointments, 'cita', 'citas')} y sus cobros${details.length > 0 ? ` (${details.join('; ')})` : ''}`,
    );
  }
  add(contents.sessionNotes, counted(contents.sessionNotes, 'nota de sesión', 'notas de sesión'));
  add(contents.clinicalRecords, counted(contents.clinicalRecords, 'historia clínica', 'historias clínicas'));
  add(contents.diagnoses, counted(contents.diagnoses, 'diagnóstico', 'diagnósticos'));
  add(contents.assessments, counted(contents.assessments, 'cuestionario aplicado', 'cuestionarios aplicados'));
  add(contents.privateNotes, counted(contents.privateNotes, 'nota privada', 'notas privadas'));
  add(contents.files, counted(contents.files, 'archivo adjunto', 'archivos adjuntos'));
  add(contents.reports, counted(contents.reports, 'informe', 'informes'));
  add(contents.consents, counted(contents.consents, 'consentimiento', 'consentimientos'));
  add(contents.familyMaps, counted(contents.familyMaps, 'mapa familiar', 'mapas familiares'));
  add(
    contents.relationalCases,
    `Su participación en ${counted(contents.relationalCases, 'caso de pareja o familia', 'casos de pareja o familia')}`,
  );
  add(contents.receipts, counted(contents.receipts, 'recibo', 'recibos'));
  add(contents.messages, counted(contents.messages, 'mensaje registrado', 'mensajes registrados'));
  add(contents.reminders, counted(contents.reminders, 'recordatorio', 'recordatorios'));
  add(
    contents.assistantConversations,
    counted(contents.assistantConversations, 'conversación con el asistente', 'conversaciones con el asistente'),
  );
  return lines;
}
