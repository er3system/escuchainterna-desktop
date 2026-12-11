/**
 * «Siguiente de hoy»: al terminar una nota, la sesión del día que toca después,
 * para pasar a ella sin volver a Inicio ni a la Agenda. Puro y determinista.
 */

export interface TodaySession {
  bookingId: string;
  patientId: string;
  patientName: string;
  startAt: string;
  /** agendada | confirmada | completada | cancelada | inasistencia */
  status: string;
}

export interface TodaySessionNote {
  bookingId: string;
  noteId: string;
  draft: boolean;
}

export interface NextSessionToday {
  bookingId: string;
  patientId: string;
  patientName: string;
  startAt: string;
  /** Nota en borrador ya empezada para esa cita (null = todavía no hay nota). */
  noteId: string | null;
}

/** Citas que ya no esperan nota: no se atendieron. */
const WITHOUT_SESSION = new Set(['cancelada', 'inasistencia']);

/**
 * Elige la primera sesión de hoy, posterior a la actual, que aún no tiene su
 * nota terminada. Si la nota abierta no viene de una cita de hoy, cuenta desde
 * `now` (lo que queda del día). Nunca devuelve la cita actual.
 */
export function nextSessionToday(
  sessions: readonly TodaySession[],
  notes: readonly TodaySessionNote[],
  currentBookingId: string | null,
  now: number,
): NextSessionToday | null {
  const noteOf = new Map(notes.map((note) => [note.bookingId, note]));
  const current = currentBookingId ? sessions.find((session) => session.bookingId === currentBookingId) : undefined;
  const after = current ? Date.parse(current.startAt) : now;
  const next = sessions
    .filter((session) => {
      if (session.bookingId === currentBookingId || WITHOUT_SESSION.has(session.status)) return false;
      const note = noteOf.get(session.bookingId);
      if (note && !note.draft) return false;
      const start = Date.parse(session.startAt);
      // Dos citas a la misma hora: el desempate por id evita saltarse una o volver atrás.
      return start > after || (current !== undefined && start === after && session.bookingId > current.bookingId);
    })
    .sort((a, b) => Date.parse(a.startAt) - Date.parse(b.startAt) || a.bookingId.localeCompare(b.bookingId))[0];
  if (!next) return null;
  return {
    bookingId: next.bookingId,
    patientId: next.patientId,
    patientName: next.patientName,
    startAt: next.startAt,
    noteId: noteOf.get(next.bookingId)?.noteId ?? null,
  };
}
