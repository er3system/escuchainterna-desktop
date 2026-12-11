import { describe, it, expect } from 'vitest';
import { DeletedPatient, PATIENT_TRASH_RETENTION_DAYS } from '@/contexts/patients/domain/DeletedPatient';
import { PatientDeletionNotConfirmedError } from '@/contexts/patients/domain/errors/PatientDeletionNotConfirmedError';
import { PatientDeletionConfirmation } from '@/contexts/patients/domain/value-objects/PatientDeletionConfirmation';
import { PatientName } from '@/contexts/patients/domain/value-objects/PatientName';
import {
  EMPTY_PATIENT_RECORD_CONTENTS,
  describePatientRecordContents,
} from '@/contexts/patients/domain/value-objects/patientRecordContents';

describe('PatientDeletionConfirmation', () => {
  const name = new PatientName('María José Peña');

  it('confirma con el nombre completo, sin exigir mayúsculas, acentos ni espacios exactos', () => {
    expect(new PatientDeletionConfirmation('María José Peña').confirms(name)).toBe(true);
    expect(new PatientDeletionConfirmation('  maria   jose PEÑA ').confirms(name)).toBe(true);
  });

  it('no confirma con un nombre parcial, distinto o vacío', () => {
    expect(new PatientDeletionConfirmation('María José').confirms(name)).toBe(false);
    expect(new PatientDeletionConfirmation('Maria Jose Pena').confirms(name)).toBe(false);
    expect(new PatientDeletionConfirmation('ELIMINAR').confirms(name)).toBe(false);
    expect(new PatientDeletionConfirmation('').confirms(name)).toBe(false);
    expect(new PatientDeletionConfirmation('   ').confirms(name)).toBe(false);
    expect(() => new PatientDeletionConfirmation('otra persona').assertConfirms(name)).toThrow(
      PatientDeletionNotConfirmedError,
    );
  });
});

describe('DeletedPatient', () => {
  const deletedAt = new Date('2026-11-25T15:00:00.000Z');
  const deleted = DeletedPatient.fromPrimitives({
    patientId: 'p-1',
    fullName: 'Paciente Demo',
    deletedAt: deletedAt.toISOString(),
    purgeAfter: DeletedPatient.purgeDateFor(deletedAt).toISOString(),
    contents: EMPTY_PATIENT_RECORD_CONTENTS,
  });
  const days = (amount: number) => new Date(deletedAt.getTime() + amount * 86_400_000);

  it('espera 30 días en la papelera', () => {
    expect(PATIENT_TRASH_RETENTION_DAYS).toBe(30);
    expect(deleted.daysLeft(deletedAt)).toBe(30);
    expect(deleted.daysLeft(days(29.5))).toBe(1);
    expect(deleted.isExpired(days(29.99))).toBe(false);
  });

  it('vence al cumplirse el plazo', () => {
    expect(deleted.isExpired(days(30))).toBe(true);
    expect(deleted.daysLeft(days(45))).toBe(0);
  });
});

describe('describePatientRecordContents', () => {
  it('de un paciente sin nada más, solo nombra su ficha', () => {
    expect(describePatientRecordContents(EMPTY_PATIENT_RECORD_CONTENTS)).toEqual([
      'La ficha con sus datos personales y de contacto',
    ]);
  });

  it('nombra con cantidades lo que se borra, en singular y plural', () => {
    const lines = describePatientRecordContents({
      ...EMPTY_PATIENT_RECORD_CONTENTS,
      appointments: 12,
      upcomingAppointments: 2,
      paidAppointments: 1,
      sessionNotes: 1,
      clinicalRecords: 1,
      files: 3,
      relationalCases: 1,
    });

    expect(lines).toEqual([
      'La ficha con sus datos personales y de contacto',
      '12 citas y sus cobros (2 futuras que salen de la agenda; 1 cobrada que deja de contar en Cobros)',
      '1 nota de sesión',
      '1 historia clínica',
      '3 archivos adjuntos',
      'Su participación en 1 caso de pareja o familia',
    ]);
  });
});
