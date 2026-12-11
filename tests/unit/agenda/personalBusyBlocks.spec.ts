import { describe, expect, it } from 'vitest';
import {
  isPersonalBusyBlock,
  overlapsPersonalBusy,
  personalBusyBlocks,
} from '@/app/(app)/agenda/personalBusyBlocks';
import { toCalendarSyncView } from '@/components/calendar-sync/calendarSyncView';
import type { CalendarSyncReport } from '@/contexts/practitioner/domain/CalendarSyncReport';

/** Fechas en hora LOCAL del equipo (como las pinta la rejilla). */
const local = (day: number, hour: number, minute = 0): Date => new Date(2026, 9, day, hour, minute);
const period = (start: Date, end: Date) => ({ start: start.toISOString(), end: end.toISOString() });
const range = (blocks: ReturnType<typeof personalBusyBlocks>) =>
  blocks.map((block) => [new Date(block.startAt).getTime(), new Date(block.endAt).getTime()]);

describe('ocupaciones personales como bloques de la Agenda', () => {
  const from = local(5, 0);
  const to = local(11, 23, 59);

  it('una ocupación normal se pinta tal cual y se reconoce como de solo lectura', () => {
    const blocks = personalBusyBlocks([period(local(6, 10), local(6, 11, 30))], from, to, 8, 20);
    expect(range(blocks)).toEqual([[local(6, 10).getTime(), local(6, 11, 30).getTime()]]);
    expect(blocks[0].title).toBe('Ocupado');
    expect(isPersonalBusyBlock(blocks[0].id)).toBe(true);
    expect(isPersonalBusyBlock('3f0c9a52-0000-4000-8000-000000000000')).toBe(false);
  });

  it('recorta al horario visible y descarta lo que queda fuera de la rejilla', () => {
    const blocks = personalBusyBlocks(
      [
        period(local(6, 6), local(6, 9)), // empieza antes de abrir
        period(local(7, 19), local(7, 22)), // termina después de cerrar
        period(local(8, 5), local(8, 7)), // todo antes de abrir
        period(local(8, 21), local(8, 23)), // todo después de cerrar
      ],
      from,
      to,
      8,
      20,
    );
    expect(range(blocks)).toEqual([
      [local(6, 8).getTime(), local(6, 9).getTime()],
      [local(7, 19).getTime(), local(7, 20).getTime()],
    ]);
  });

  it('un día completo o varios días se parten por día, sin pasar a medianoche', () => {
    const blocks = personalBusyBlocks([period(local(6, 0), local(8, 0))], from, to, 8, 20);
    expect(range(blocks)).toEqual([
      [local(6, 8).getTime(), local(6, 20).getTime()],
      [local(7, 8).getTime(), local(7, 20).getTime()],
    ]);
    const fullGrid = personalBusyBlocks([period(local(6, 0), local(7, 0))], from, to, 0, 24);
    expect(range(fullGrid)).toEqual([[local(6, 0).getTime(), local(6, 23, 59).getTime()]]);
    expect(new Set(blocks.map((block) => block.id)).size).toBe(blocks.length);
  });

  it('ignora lo que cae fuera del periodo visible y los intervalos vacíos', () => {
    const blocks = personalBusyBlocks(
      [
        period(local(1, 10), local(1, 11)),
        period(local(20, 10), local(20, 11)),
        period(local(6, 10), local(6, 10)),
        { start: 'no es una fecha', end: 'tampoco' },
      ],
      from,
      to,
      8,
      20,
    );
    expect(blocks).toEqual([]);
  });
});

describe('resumen de sincronización para la interfaz', () => {
  const report = (busy: CalendarSyncReport['busy']): CalendarSyncReport => ({
    source: 'ical',
    syncedAt: '2026-10-05T12:00:00.000Z',
    googleConnected: false,
    feedConnected: true,
    autoPublish: false,
    published: null,
    busy,
    conflicts: [{ bookingId: 'b', start: '2026-10-06T15:00:00.000Z', end: '2026-10-06T16:00:00.000Z' }],
    attention: null,
    message: '',
  });

  it('no incluye las ocupaciones, solo cuántas son y si cambiaron', () => {
    const busy = [{ start: '2026-10-06T15:30:00.000Z', end: '2026-10-06T17:00:00.000Z' }];
    const view = toCalendarSyncView(report(busy));
    expect(view.busyPeriods).toBe(1);
    expect(view.conflicts).toHaveLength(1);
    expect(JSON.stringify(view)).not.toContain('15:30');
    expect('busy' in view).toBe(false);
    expect(toCalendarSyncView(report(busy)).busyVersion).toBe(view.busyVersion);
    expect(toCalendarSyncView(report([])).busyVersion).not.toBe(view.busyVersion);
    expect(
      toCalendarSyncView(report([{ start: '2026-10-06T15:30:00.000Z', end: '2026-10-06T17:30:00.000Z' }])).busyVersion,
    ).not.toBe(view.busyVersion);
  });
});

describe('aviso previo al reservar sobre una ocupación personal', () => {
  const busy = [period(local(6, 10), local(6, 11, 30))];

  it('avisa cuando la sesión pisa la ocupación, aunque sea parcialmente', () => {
    expect(overlapsPersonalBusy(busy, '2026-10-06', '10:00', 60)).toBe(true);
    expect(overlapsPersonalBusy(busy, '2026-10-06', '09:30', 60)).toBe(true); // termina dentro
    expect(overlapsPersonalBusy(busy, '2026-10-06', '11:00', 60)).toBe(true); // empieza dentro
    expect(overlapsPersonalBusy(busy, '2026-10-06', '09:00', 180)).toBe(true); // la envuelve
  });

  it('no avisa si solo se tocan los bordes, es otro día o faltan datos', () => {
    expect(overlapsPersonalBusy(busy, '2026-10-06', '09:00', 60)).toBe(false); // acaba justo al empezar
    expect(overlapsPersonalBusy(busy, '2026-10-06', '11:30', 60)).toBe(false); // empieza justo al acabar
    expect(overlapsPersonalBusy(busy, '2026-10-07', '10:00', 60)).toBe(false);
    expect(overlapsPersonalBusy([], '2026-10-06', '10:00', 60)).toBe(false);
    expect(overlapsPersonalBusy(busy, '2026-10-06', '', 60)).toBe(false);
    expect(overlapsPersonalBusy(busy, '', '10:00', 60)).toBe(false);
    expect(overlapsPersonalBusy(busy, '2026-10-06', '10:00', 0)).toBe(false);
    expect(overlapsPersonalBusy(busy, '2026-13-40', '10:00', 60)).toBe(false);
  });
});
