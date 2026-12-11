import { describe, it, expect } from 'vitest';
import { ArchivePatient } from '@/contexts/patients/application/archive-patient/ArchivePatient';
import { SearchPatients } from '@/contexts/patients/application/search-patients/SearchPatients';
import { SearchPatientsQuery } from '@/contexts/patients/application/search-patients/SearchPatientsQuery';
import { Patient } from '@/contexts/patients/domain/Patient';
import { PatientAlreadyArchivedError } from '@/contexts/patients/domain/errors/PatientAlreadyArchivedError';
import { PatientIsNotArchivedError } from '@/contexts/patients/domain/errors/PatientIsNotArchivedError';
import { PatientNotFoundError } from '@/contexts/patients/domain/errors/PatientNotFoundError';
import { InMemoryPatientRepository } from './InMemoryPatientRepository';

function patient(id: string, archived = false): Patient {
  return Patient.fromPrimitives({
    id,
    fullName: 'Paciente Demo',
    email: '',
    phone: '',
    birthDate: null,
    gender: '',
    consultationReason: '',
    therapyStartDate: null,
    emergencyContactName: '',
    emergencyContactPhone: '',
    notes: '',
    tags: [],
    archived,
    createdAt: '2026-01-10T10:00:00.000Z',
  });
}

describe('ArchivePatient', () => {
  it('archiva un paciente activo y lo deja fuera de los activos', async () => {
    const patients = new InMemoryPatientRepository();
    await patients.save(patient('p-1'));

    await new ArchivePatient(patients).archive('p-1');

    expect((await patients.findById('p-1'))?.isArchived()).toBe(true);
    // Sale de la lista de activos y queda en «Archivados».
    const search = new SearchPatients(patients);
    expect(await search.search(new SearchPatientsQuery({}))).toHaveLength(0);
    expect(await search.search(new SearchPatientsQuery({ archived: 'archivados' }))).toHaveLength(1);
  });

  it('reactiva un paciente archivado sin perder sus datos', async () => {
    const patients = new InMemoryPatientRepository();
    await patients.save(patient('p-1', true));

    await new ArchivePatient(patients).restore('p-1');

    const restored = await patients.findById('p-1');
    expect(restored?.isArchived()).toBe(false);
    expect(restored?.toPrimitives().fullName).toBe('Paciente Demo');
  });

  it('no archiva dos veces ni reactiva a quien no está archivado', async () => {
    const patients = new InMemoryPatientRepository();
    await patients.save(patient('activo'));
    await patients.save(patient('archivado', true));
    const useCase = new ArchivePatient(patients);

    await expect(useCase.archive('archivado')).rejects.toBeInstanceOf(PatientAlreadyArchivedError);
    await expect(useCase.restore('activo')).rejects.toBeInstanceOf(PatientIsNotArchivedError);
  });

  it('un paciente que no es de esta consulta no existe para archivarlo', async () => {
    const useCase = new ArchivePatient(new InMemoryPatientRepository());

    await expect(useCase.archive('de-otra-cuenta')).rejects.toBeInstanceOf(PatientNotFoundError);
    await expect(useCase.restore('de-otra-cuenta')).rejects.toBeInstanceOf(PatientNotFoundError);
  });
});
