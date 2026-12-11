import type { DatabaseAdapter } from '@/shared/infrastructure/persistence/DatabaseAdapter';
import { getDatabaseAdapter } from '@/shared/infrastructure/persistence/SqliteAdapter';
import type {
  BookingNoteState,
  DraftSessionNote,
  DraftSessionNotesReader,
} from '../../domain/repositories/DraftSessionNotesReader';

interface DraftRow {
  id: string;
  patient_id: string;
  full_name: string;
  title: string;
  updated_at: string;
}

interface BookingNoteRow {
  booking_id: string;
  id: string;
  draft: number;
}

const MAX_BOOKINGS = 200;

/** Notas guiadas del dueño en sesión para Inicio y la agenda (sin contenido clínico). */
export class SqliteDraftSessionNotesReader implements DraftSessionNotesReader {
  public constructor(
    private readonly ownerUserId: string,
    private readonly db: DatabaseAdapter = getDatabaseAdapter(),
  ) {}

  public async listDrafts(limit: number): Promise<DraftSessionNote[]> {
    const rows = await this.db.query<DraftRow>(
      `SELECT n.id, n.patient_id, p.full_name, n.title, n.updated_at
         FROM session_notes n
         JOIN patients p ON p.id = n.patient_id AND p.owner_user_id = n.owner_user_id
        WHERE n.owner_user_id = ? AND n.draft = 1 AND n.archived = 0 AND p.archived = 0
        ORDER BY n.updated_at DESC
        LIMIT ?`,
      [this.ownerUserId, Math.max(1, Math.min(50, Math.trunc(limit)))],
    );
    return rows.map((row) => ({
      noteId: row.id,
      patientId: row.patient_id,
      patientName: row.full_name,
      title: row.title,
      updatedAt: row.updated_at,
    }));
  }

  public async notesForBookings(bookingIds: string[]): Promise<BookingNoteState[]> {
    const ids = [...new Set(bookingIds.filter((id) => id !== ''))].slice(0, MAX_BOOKINGS);
    if (ids.length === 0) return [];
    const marks = ids.map(() => '?').join(', ');
    const rows = await this.db.query<BookingNoteRow>(
      `SELECT booking_id, id, draft
         FROM session_notes
        WHERE owner_user_id = ? AND archived = 0 AND booking_id IN (${marks})
        ORDER BY created_at ASC`,
      [this.ownerUserId, ...ids],
    );
    // Si una cita tuviera más de una nota, gana la más reciente (igual que findByBooking).
    const latest = new Map<string, BookingNoteState>();
    for (const row of rows) {
      latest.set(row.booking_id, { bookingId: row.booking_id, noteId: row.id, draft: row.draft === 1 });
    }
    return [...latest.values()];
  }
}
