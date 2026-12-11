import type { CalendarSessionSlot } from './CalendarSessionSlot';

function fnv1a(text: string, seed: number): number {
  let hash = seed >>> 0;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash;
}

/**
 * Huella de los horarios publicables: cambia cuando se crea, mueve o cancela
 * una sesión. Sirve para NO volver a publicar en Google si nada cambió. No es
 * criptográfica ni sale del equipo.
 */
export function calendarScheduleFingerprint(slots: readonly CalendarSessionSlot[]): string {
  const lines = slots
    .map((slot) => {
      const time = slot.time.toPrimitives();
      return `${slot.booking.toString()}|${time.start}|${time.end}`;
    })
    .sort();
  const text = lines.join('\n');
  return `${lines.length}-${fnv1a(text, 0x811c9dc5).toString(16)}${fnv1a(text, 0x9e3779b1).toString(16)}`;
}
