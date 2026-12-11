import { endOfDay, startOfDay } from 'date-fns';
import type { SessionNotePrimitives } from '@/contexts/clinical-records/domain/SessionNote';
import type { NoteFormatKey } from '@/contexts/clinical-records/domain/noteFormats';
import type { NoteModelKey } from '@/contexts/clinical-records/domain/noteGuides';
import { SqliteDraftSessionNotesReader } from '@/contexts/clinical-records/infrastructure/persistence/SqliteDraftSessionNotesReader';
import { SqliteNotePreferences } from '@/contexts/clinical-records/infrastructure/persistence/SqliteNotePreferences';
import { SqlitePatientBookingsReader } from '@/contexts/clinical-records/infrastructure/persistence/SqlitePatientBookingsReader';
import { SqlitePatientDirectory } from '@/contexts/clinical-records/infrastructure/persistence/SqlitePatientDirectory';
import { CalendarBookings } from '@/contexts/scheduling/application/calendar-bookings/CalendarBookings';
import { CalendarBookingsQuery } from '@/contexts/scheduling/application/calendar-bookings/CalendarBookingsQuery';
import { SqliteBookingCalendarReadModel } from '@/contexts/scheduling/infrastructure/persistence/SqliteBookingCalendarReadModel';
import { ownerCanActuallyCharge } from '@/shared/infrastructure/auth/dataOwner';
import { nextSessionToday, type NextSessionToday } from './nextSessionToday';
import type { NoteBooking } from './SessionCloseBar';

export interface GuidedNoteWorkspaceData {
  patientName: string;
  defaults: { model: NoteModelKey | null; format: NoteFormatKey | null };
  booking: NoteBooking | null;
  /** Sesión de hoy que toca después de esta nota (null = no queda ninguna por anotar). */
  nextToday: NextSessionToday | null;
}

/**
 * Datos de servidor que acompañan a una nota guiada en su espacio de trabajo:
 * nombre del paciente, predeterminados del profesional y la cita ligada (para
 * cerrar la sesión desde la nota). Lo comparten la página de la sesión y el
 * panel de la Evolución. Todo acotado al dueño en sesión.
 */
export async function loadGuidedNoteWorkspaceData(
  ownerUserId: string,
  note: Pick<SessionNotePrimitives, 'patientId' | 'bookingId'>,
): Promise<GuidedNoteWorkspaceData> {
  const preferences = new SqliteNotePreferences(ownerUserId);
  const [patient, model, format] = await Promise.all([
    new SqlitePatientDirectory(ownerUserId).findSummary(note.patientId),
    preferences.defaultModel(),
    preferences.defaultFormat(),
  ]);

  let booking: NoteBooking | null = null;
  if (note.bookingId) {
    const item = (await new SqlitePatientBookingsReader(ownerUserId).listByPatient(note.patientId)).find(
      (candidate) => candidate.bookingId === note.bookingId,
    );
    if (item) {
      booking = {
        bookingId: item.bookingId,
        startAt: item.startAt,
        status: item.status,
        paid: item.paymentStatus === 'pagada',
        canCharge: await ownerCanActuallyCharge(ownerUserId),
      };
    }
  }

  // «Siguiente de hoy»: solo ids, nombre y hora; nunca contenido clínico.
  const now = new Date();
  const today = await new CalendarBookings(new SqliteBookingCalendarReadModel(ownerUserId)).list(
    new CalendarBookingsQuery({ fromIso: startOfDay(now).toISOString(), toIso: endOfDay(now).toISOString() }),
  );
  const nextToday = nextSessionToday(
    today.map((item) => ({
      bookingId: item.id,
      patientId: item.patientId,
      patientName: item.patientName,
      startAt: item.startAt,
      status: item.status,
    })),
    today.length > 0
      ? await new SqliteDraftSessionNotesReader(ownerUserId).notesForBookings(today.map((item) => item.id))
      : [],
    note.bookingId ?? null,
    now.getTime(),
  );

  return { patientName: patient?.fullName ?? '', defaults: { model, format }, booking, nextToday };
}
