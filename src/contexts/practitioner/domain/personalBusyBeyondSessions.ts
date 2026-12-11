import type { BusyInterval } from './PersonalCalendarFeed';

/**
 * Ocupaciones personales que NO son las propias sesiones.
 *
 * Mucha gente ya anota sus sesiones en su calendario personal (a mano o
 * importando el archivo de la agenda). Esas anotaciones llegan aquí como
 * ocupaciones con exactamente el mismo horario que la sesión; avisar de un
 * «cruce» en cada una haría inútil el aviso. Regla: una ocupación que queda
 * cubierta EXACTAMENTE por una o varias sesiones seguidas se considera la
 * propia agenda y se descarta. Cualquier minuto de más o de menos la conserva.
 *
 * Límite asumido: un compromiso ajeno con el mismo horario exacto que una
 * sesión no se distingue de ella y no produce aviso.
 */
export function personalBusyBeyondSessions(
  busy: readonly BusyInterval[],
  sessions: readonly BusyInterval[],
): BusyInterval[] {
  const ordered = [...sessions].sort((a, b) => a.start - b.start);
  return busy.filter((interval) => {
    let covered = interval.start;
    let any = false;
    for (const session of ordered) {
      if (session.start < interval.start || session.end > interval.end) continue;
      if (session.start > covered) return true; // hueco sin sesión: hay algo más ahí
      covered = Math.max(covered, session.end);
      any = true;
    }
    return !(any && covered === interval.end);
  });
}
