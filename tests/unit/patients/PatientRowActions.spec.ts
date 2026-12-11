import { describe, it, expect } from 'vitest';
import { patientRowActions } from '@/app/(app)/pacientes/patientRowActions';

const professional = { canManagePatients: true, canDeletePatients: true };

describe('patientRowActions (menú «⋯» de un paciente en la lista)', () => {
  it('a un paciente activo se le puede abrir, editar, agendar, archivar y eliminar', () => {
    const actions = patientRowActions({ id: 'p-1', archived: false }, professional);

    expect(actions.map((action) => action.label)).toEqual([
      'Abrir ficha',
      'Editar datos',
      'Agendar cita',
      'Archivar',
      'Eliminar…',
    ]);
    expect(actions.map((action) => action.href)).toEqual([
      '/pacientes/p-1',
      '/pacientes/p-1?editar=1',
      '/agenda?paciente=p-1',
      undefined,
      undefined,
    ]);
  });

  it('a un paciente archivado se le ofrece reactivar, no archivar ni agendar', () => {
    const actions = patientRowActions({ id: 'p-1', archived: true }, professional);

    expect(actions.map((action) => action.key)).toEqual(['abrir', 'reactivar', 'eliminar']);
  });

  it('eliminar es lo único destructivo y va al final', () => {
    for (const archived of [false, true]) {
      const actions = patientRowActions({ id: 'p-1', archived }, professional);
      expect(actions.filter((action) => action.destructive).map((action) => action.key)).toEqual(['eliminar']);
      expect(actions.at(-1)?.key).toBe('eliminar');
    }
  });

  it('un asistente no archiva, reactiva ni elimina', () => {
    const assistant = { canManagePatients: false, canDeletePatients: false };

    expect(patientRowActions({ id: 'p-1', archived: false }, assistant).map((action) => action.key)).toEqual([
      'abrir',
      'editar',
      'agendar',
    ]);
    expect(patientRowActions({ id: 'p-1', archived: true }, assistant).map((action) => action.key)).toEqual(['abrir']);
  });

  it('sin papelera (edición web) no se ofrece eliminar', () => {
    const web = { canManagePatients: true, canDeletePatients: false };

    expect(patientRowActions({ id: 'p-1', archived: false }, web).map((action) => action.key)).not.toContain('eliminar');
  });
});
