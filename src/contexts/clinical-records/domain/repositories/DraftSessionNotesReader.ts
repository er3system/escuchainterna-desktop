/** Nota guiada en borrador, con lo justo para retomarla desde Inicio. */
export interface DraftSessionNote {
  noteId: string;
  patientId: string;
  patientName: string;
  title: string;
  updatedAt: string;
}

/** Estado de la nota de una cita: para ofrecer «Tomar notas», «Continuar» o «Ver nota». */
export interface BookingNoteState {
  bookingId: string;
  noteId: string;
  draft: boolean;
}

/**
 * Read model de las notas de sesión para la agenda del día e Inicio. Nunca
 * devuelve contenido clínico: solo ids, títulos y el estado de borrador.
 */
export interface DraftSessionNotesReader {
  /** Notas en borrador del profesional en sesión, más recientes primero. */
  listDrafts(limit: number): Promise<DraftSessionNote[]>;
  /** Nota (no archivada) de cada cita indicada, si la tiene. */
  notesForBookings(bookingIds: string[]): Promise<BookingNoteState[]>;
}
