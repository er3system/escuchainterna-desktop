/** Lectura del día para «Hoy»: qué sesión sigue, qué ratos quedan libres y la frase del encabezado. Puro. */

export interface DayBooking {
  id: string;
  startAt: string;
  endAt: string;
  /** agendada | confirmada | completada | cancelada | inasistencia */
  status: string;
}

export interface FreeGap {
  fromIso: string;
  toIso: string;
}

const WAITING = new Set(['agendada', 'confirmada']);
const NOT_ATTENDED = new Set(['cancelada', 'inasistencia']);
const MIN_GAP_MS = 60 * 60 * 1000;
const COUNT_WORDS = ['', 'Una', 'Dos', 'Tres', 'Cuatro', 'Cinco', 'Seis', 'Siete', 'Ocho', 'Nueve', 'Diez'];

const byStart = (a: DayBooking, b: DayBooking) => Date.parse(a.startAt) - Date.parse(b.startAt);

/** La sesión en curso o, si no hay, la primera que falta por atender. */
export function upcomingBooking<T extends DayBooking>(bookings: readonly T[], now: number): T | null {
  return [...bookings].sort(byStart).find((booking) => WAITING.has(booking.status) && Date.parse(booking.endAt) > now) ?? null;
}

export function isOngoing(booking: DayBooking, now: number): boolean {
  return Date.parse(booking.startAt) <= now && Date.parse(booking.endAt) > now;
}

/** Ratos libres de una hora o más entre dos sesiones, por el id de la sesión que va después. */
export function freeGaps(bookings: readonly DayBooking[]): Map<string, FreeGap> {
  const gaps = new Map<string, FreeGap>();
  let busyUntil: string | null = null;
  for (const booking of [...bookings].sort(byStart)) {
    // Una sesión cancelada no ocupa la hora.
    if (booking.status === 'cancelada') continue;
    if (busyUntil && Date.parse(booking.startAt) - Date.parse(busyUntil) >= MIN_GAP_MS) {
      gaps.set(booking.id, { fromIso: busyUntil, toIso: booking.startAt });
    }
    if (!busyUntil || Date.parse(booking.endAt) > Date.parse(busyUntil)) busyUntil = booking.endAt;
  }
  return gaps;
}

/** «Cuatro sesiones hoy, la próxima a las 10:00». `time` da la hora ya escrita. */
export function daySentence(bookings: readonly DayBooking[], now: number, time: (iso: string) => string): string {
  const total = bookings.filter((booking) => !NOT_ATTENDED.has(booking.status)).length;
  if (total === 0) return 'Hoy no tienes sesiones';
  const count = `${COUNT_WORDS[total] ?? total} ${total === 1 ? 'sesión' : 'sesiones'} hoy`;
  const next = upcomingBooking(bookings, now);
  if (!next) return count;
  if (isOngoing(next, now)) return `${count}, una en curso`;
  return total === 1 ? `${count}, a las ${time(next.startAt)}` : `${count}, la próxima a las ${time(next.startAt)}`;
}
