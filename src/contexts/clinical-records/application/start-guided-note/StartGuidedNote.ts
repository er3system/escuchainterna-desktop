import { randomUUID } from 'node:crypto';
import { SessionNote } from '../../domain/SessionNote';
import { DEFAULT_NOTE_FORMAT } from '../../domain/noteFormats';
import { DEFAULT_NOTE_MODEL, noteModelForHistoryTemplate } from '../../domain/noteGuides';
import { SessionBookingNotFoundError } from '../../domain/errors/SessionBookingNotFoundError';
import type { ClinicalRecordRepository } from '../../domain/repositories/ClinicalRecordRepository';
import type { NotePreferences } from '../../domain/repositories/NotePreferences';
import type { PatientBookingsReader } from '../../domain/repositories/PatientBookingsReader';
import type {
  BookingSessionNoteFinder,
  SessionNoteRepository,
} from '../../domain/repositories/SessionNoteRepository';
import type { StartGuidedNoteMessage } from './StartGuidedNoteMessage';

export interface StartedGuidedNote {
  noteId: string;
  /** true si la cita ya tenía nota y se retoma en vez de crear otra. */
  resumed: boolean;
}

/**
 * «Tomar notas»: abre una nota guiada con el mínimo de decisiones. Si la cita ya
 * tiene nota, la retoma. Si no, crea un borrador que HEREDA modelo y formato:
 *
 * - modelo: el de la última nota guiada del paciente → el de la plantilla con la
 *   que se inició su historia clínica → el predeterminado del profesional;
 * - formato: el de la última nota guiada del paciente → el predeterminado del
 *   profesional.
 */
export class StartGuidedNote {
  public constructor(
    private readonly notes: SessionNoteRepository & BookingSessionNoteFinder,
    private readonly records: Pick<ClinicalRecordRepository, 'findPrimaryHistory'>,
    private readonly bookings: PatientBookingsReader,
    private readonly preferences: Pick<NotePreferences, 'defaultModel' | 'defaultFormat'>,
  ) {}

  public async execute(message: StartGuidedNoteMessage): Promise<StartedGuidedNote> {
    const patientId = message.patientId();
    const bookingId = message.bookingId();

    if (bookingId !== null) {
      const patientBookings = await this.bookings.listByPatient(patientId);
      if (!patientBookings.some((booking) => booking.bookingId === bookingId)) {
        throw new SessionBookingNotFoundError();
      }
      const existing = await this.notes.findByBooking(bookingId);
      if (existing && existing.belongsTo(patientId)) return { noteId: existing.noteId(), resumed: true };
    }

    const previous = (await this.notes.listByPatient(patientId)).map((note) => note.toPrimitives());
    const lastGuided = previous
      .filter((note) => note.noteFormat)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];

    const modelKey =
      lastGuided?.modelKey ??
      noteModelForHistoryTemplate((await this.records.findPrimaryHistory(patientId))?.toPrimitives().templateId) ??
      (await this.preferences.defaultModel()) ??
      DEFAULT_NOTE_MODEL;
    const noteFormat = lastGuided?.noteFormat ?? (await this.preferences.defaultFormat()) ?? DEFAULT_NOTE_FORMAT;

    const active = previous.filter((note) => !note.archived);
    const maxPosition = previous.reduce((max, note) => Math.max(max, note.position ?? 0), -1);
    const note = SessionNote.createGuided({
      id: randomUUID(),
      patientId,
      bookingId,
      title: `Sesión ${active.length + 1}`,
      modelKey,
      noteFormat,
      position: maxPosition + 1,
    });
    await this.notes.save(note);
    return { noteId: note.noteId(), resumed: false };
  }
}
