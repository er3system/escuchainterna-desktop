import { describe, expect, it } from 'vitest';
import { daySentence, freeGaps, isOngoing, upcomingBooking, type DayBooking } from '@/app/(app)/inicio/dayAgenda';

const at = (hour: number, minute = 0): string => new Date(2026, 10, 14, hour, minute).toISOString();
const booking = (id: string, hour: number, status = 'agendada'): DayBooking => ({ id, startAt: at(hour), endAt: at(hour + 1), status });
const time = (iso: string): string => `${new Date(iso).getHours()}:00`;
const now = (hour: number, minute = 0): number => Date.parse(at(hour, minute));

describe('lectura del día en «Hoy»', () => {
  const day = [booking('c', 16), booking('a', 9, 'completada'), booking('b', 10, 'confirmada')];

  it('sigue la primera sesión sin atender, aunque lleguen desordenadas', () => {
    expect(upcomingBooking(day, now(9, 30))?.id).toBe('b');
    expect(upcomingBooking(day, now(11))?.id).toBe('c');
    expect(upcomingBooking(day, now(18))).toBeNull();
  });

  it('salta las canceladas y las inasistencias', () => {
    expect(upcomingBooking([booking('x', 10, 'cancelada'), booking('y', 11, 'inasistencia'), booking('z', 12)], now(9))?.id).toBe('z');
  });

  it('una sesión empezada está en curso hasta su hora de fin', () => {
    expect(isOngoing(booking('b', 10), now(10, 30))).toBe(true);
    expect(isOngoing(booking('b', 10), now(11))).toBe(false);
  });

  it('marca los ratos libres de una hora o más y una cancelada no los corta', () => {
    const gaps = freeGaps([...day, booking('n', 13, 'cancelada')]);
    expect([...gaps]).toEqual([['c', { fromIso: at(11), toIso: at(16) }]]);
    expect(freeGaps([booking('a', 9), booking('b', 10)]).size).toBe(0);
  });

  it('dos sesiones a la vez no inventan un rato libre', () => {
    const long = { ...booking('l', 9), endAt: at(12) };
    expect(freeGaps([long, booking('m', 10), booking('n', 12)]).size).toBe(0);
  });

  it('escribe la frase del encabezado', () => {
    expect(daySentence(day, now(9, 30), time)).toBe('Tres sesiones hoy, la próxima a las 10:00');
    expect(daySentence(day, now(10, 30), time)).toBe('Tres sesiones hoy, una en curso');
    expect(daySentence(day, now(18), time)).toBe('Tres sesiones hoy');
    expect(daySentence([booking('a', 9)], now(8), time)).toBe('Una sesión hoy, a las 9:00');
    expect(daySentence([booking('a', 9, 'cancelada')], now(8), time)).toBe('Hoy no tienes sesiones');
  });
});
