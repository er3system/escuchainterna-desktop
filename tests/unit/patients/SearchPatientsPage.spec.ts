import { describe, expect, it } from 'vitest';
import { PATIENTS_PER_PAGE, SearchPatients } from '@/contexts/patients/application/search-patients/SearchPatients';
import { SearchPatientsQuery } from '@/contexts/patients/application/search-patients/SearchPatientsQuery';
import type { PatientSearchCriteria } from '@/contexts/patients/domain/repositories/PatientRepository';
import { InMemoryPatientRepository } from './InMemoryPatientRepository';

describe('lista de pacientes por páginas', () => {
  const reads: [number, number][] = [];
  const total = PATIENTS_PER_PAGE * 2 + 1;
  class Counting extends InMemoryPatientRepository {
    public async searchPage(_criteria: PatientSearchCriteria, limit: number, offset: number) {
      reads.push([limit, offset]);
      return { patients: [], total };
    }
  }
  const page = (number: number) => new SearchPatients(new Counting()).searchPage(new SearchPatientsQuery({}), number);

  it('pide solo una página e informa del total', async () => {
    reads.length = 0;
    expect(await page(2)).toMatchObject({ page: 2, pages: 3, total });
    expect(reads).toEqual([[PATIENTS_PER_PAGE, PATIENTS_PER_PAGE]]);
  });

  it('una página inválida abre la primera y una de más, la última', async () => {
    expect((await page(Number.NaN)).page).toBe(1);
    expect((await page(-3)).page).toBe(1);
    expect((await page(99)).page).toBe(3);
  });
});
