/**
 * Convierte las ocupaciones del calendario personal (Google) en bloques de
 * SOLO LECTURA para la rejilla de la Agenda. Puro y determinista: parte cada
 * ocupación por día local y la recorta al horario visible de la rejilla, para
 * que un día completo ocupado no estire ni desborde la vista.
 */

export const PERSONAL_BUSY_PREFIX = 'gcal:';
/** Corto a propósito: cabe en una columna de la vista Semana. El detalle lo explica el modal. */
export const PERSONAL_BUSY_TITLE = 'Ocupado';

export interface PersonalBusyBlock {
  id: string;
  startAt: string;
  endAt: string;
  title: string;
}

export function isPersonalBusyBlock(id: string): boolean {
  return id.startsWith(PERSONAL_BUSY_PREFIX);
}

/**
 * ¿Una sesión que empieza el día `date` ('yyyy-MM-dd') a las `time` ('HH:mm', hora
 * local, igual que la interpreta la reserva) y dura `durationMinutes` pisa alguna
 * ocupación del calendario personal? Sirve para avisar ANTES de guardar.
 */
export function overlapsPersonalBusy(
  busy: ReadonlyArray<{ start: string; end: string }>,
  date: string,
  time: string,
  durationMinutes: number,
): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(time) || !(durationMinutes > 0)) return false;
  const start = new Date(`${date}T${time}:00`).getTime();
  if (Number.isNaN(start)) return false;
  const end = start + durationMinutes * 60_000;
  return busy.some((period) => Date.parse(period.start) < end && Date.parse(period.end) > start);
}

const MAX_BLOCKS = 400;

export function personalBusyBlocks(
  busy: ReadonlyArray<{ start: string; end: string }>,
  from: Date,
  to: Date,
  gridStartHour: number,
  gridEndHour: number,
): PersonalBusyBlock[] {
  const blocks: PersonalBusyBlock[] = [];
  const firstMinute = Math.max(0, gridStartHour) * 60;
  // 24:00 sería las 00:00 del día siguiente: la rejilla lo pintaría en el día equivocado.
  const lastMinute = Math.min(24 * 60 - 1, gridEndHour * 60);
  for (const period of busy) {
    const start = Math.max(Date.parse(period.start), from.getTime());
    const end = Math.min(Date.parse(period.end), to.getTime());
    if (!(end > start)) continue;
    const day = new Date(start);
    day.setHours(0, 0, 0, 0);
    for (; day.getTime() < end && blocks.length < MAX_BLOCKS; day.setDate(day.getDate() + 1)) {
      const opens = new Date(day);
      opens.setMinutes(firstMinute);
      const closes = new Date(day);
      closes.setMinutes(lastMinute);
      const segmentStart = Math.max(start, opens.getTime());
      const segmentEnd = Math.min(end, closes.getTime());
      if (segmentEnd - segmentStart < 60_000) continue;
      const startAt = new Date(segmentStart).toISOString();
      blocks.push({
        id: `${PERSONAL_BUSY_PREFIX}${startAt}`,
        startAt,
        endAt: new Date(segmentEnd).toISOString(),
        title: PERSONAL_BUSY_TITLE,
      });
    }
  }
  return blocks;
}
