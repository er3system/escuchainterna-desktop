import type { SessionNote } from '../SessionNote';

/**
 * Búsqueda de la nota ligada a una cita. Puerto aparte (y no un método más del
 * repositorio) porque solo lo necesita «Tomar notas» desde la agenda.
 */
export interface BookingSessionNoteFinder {
  /** Nota NO archivada de esa cita, para retomarla en vez de duplicarla. */
  findByBooking(bookingId: string): Promise<SessionNote | null>;
}

export interface SessionNoteRepository {
  save(note: SessionNote): Promise<void>;
  findById(id: string): Promise<SessionNote | null>;
  listByPatient(patientId: string): Promise<SessionNote[]>;
  delete(id: string): Promise<void>;
}
