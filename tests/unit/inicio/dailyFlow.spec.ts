import { describe, expect, it } from 'vitest';
import { greetingName } from '@/app/(app)/inicio/greetingName';
import {
  nextSessionToday,
  type TodaySession,
} from '@/app/(app)/pacientes/[id]/sesiones/[noteId]/nextSessionToday';

const at = (hour: number, minute = 0): string => new Date(2026, 10, 14, hour, minute).toISOString();
const session = (bookingId: string, hour: number, status = 'agendada'): TodaySession => ({
  bookingId,
  patientId: `paciente-${bookingId}`,
  patientName: `Paciente ${bookingId}`,
  startAt: at(hour),
  status,
});
const day = [session('a', 9), session('b', 11), session('c', 16)];
const noon = Date.parse(at(12));

describe('siguiente sesión de hoy al terminar una nota', () => {
  it('ofrece la sesión posterior a la cita de la nota, aunque ya haya pasado su hora', () => {
    expect(nextSessionToday(day, [], 'a', noon)).toEqual({
      bookingId: 'b',
      patientId: 'paciente-b',
      patientName: 'Paciente b',
      startAt: at(11),
      noteId: null,
    });
    expect(nextSessionToday(day, [], 'b', noon)?.bookingId).toBe('c');
    expect(nextSessionToday(day, [], 'c', noon)).toBeNull();
  });

  it('salta las canceladas, las inasistencias y las que ya tienen la nota terminada', () => {
    const mixed = [session('a', 9), session('b', 10, 'cancelada'), session('c', 11, 'inasistencia'), session('d', 12), session('e', 13)];
    const notes = [{ bookingId: 'd', noteId: 'nota-d', draft: false }];
    expect(nextSessionToday(mixed, notes, 'a', noon)?.bookingId).toBe('e');
  });

  it('lleva a la nota en borrador si la siguiente ya se había empezado', () => {
    const notes = [{ bookingId: 'b', noteId: 'nota-b', draft: true }];
    expect(nextSessionToday(day, notes, 'a', noon)).toMatchObject({ bookingId: 'b', noteId: 'nota-b' });
  });

  it('incluye una sesión ya realizada que sigue sin nota', () => {
    const done = [session('a', 9), session('b', 11, 'completada')];
    expect(nextSessionToday(done, [], 'a', noon)?.bookingId).toBe('b');
  });

  it('si la nota no viene de una cita de hoy, cuenta desde la hora actual', () => {
    expect(nextSessionToday(day, [], null, noon)?.bookingId).toBe('c');
    expect(nextSessionToday(day, [], 'cita-de-otro-dia', noon)?.bookingId).toBe('c');
    expect(nextSessionToday(day, [], null, Date.parse(at(17)))).toBeNull();
    expect(nextSessionToday([], [], 'a', noon)).toBeNull();
  });

  it('con dos citas a la misma hora recorre ambas sin repetir ni volver atrás', () => {
    const twins = [session('y', 9), session('x', 9), session('z', 10)];
    expect(nextSessionToday(twins, [], 'x', noon)?.bookingId).toBe('y');
    expect(nextSessionToday(twins, [], 'y', noon)?.bookingId).toBe('z');
  });

  it('nunca propone la propia cita de la nota', () => {
    expect(nextSessionToday([session('a', 9)], [], 'a', Date.parse(at(8)))).toBeNull();
  });
});

describe('nombre del saludo de Inicio', () => {
  it('usa el primer nombre y se salta los tratamientos', () => {
    expect(greetingName('Laura Gómez')).toBe('Laura');
    expect(greetingName('  Psic. Laura Gómez ')).toBe('Laura');
    expect(greetingName('Dra. Mtra. Ana María Ruiz')).toBe('Ana');
    expect(greetingName('DR CARLOS PEÑA')).toBe('CARLOS');
    expect(greetingName('Lic Sofía')).toBe('Sofía');
  });

  it('sin nombre utilizable devuelve vacío (el saludo queda en «Hola»)', () => {
    expect(greetingName('')).toBe('');
    expect(greetingName('   ')).toBe('');
    expect(greetingName('Psic.')).toBe('');
    expect(greetingName('Dra. Mtra.')).toBe('');
  });
});
