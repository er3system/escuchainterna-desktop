import { Patient, PatientPrimitives } from '../../domain/Patient';
import { PatientRepository } from '../../domain/repositories/PatientRepository';
import { SearchPatientsQuery } from './SearchPatientsQuery';

export interface PatientListItem extends PatientPrimitives {
  /** false ⇒ la UI marca el teléfono en rojo: no llegan mensajes de WhatsApp. */
  phoneReachableByWhatsApp: boolean;
}

export const PATIENTS_PER_PAGE = 50;

export interface PatientListPage {
  items: PatientListItem[];
  total: number;
  page: number;
  pages: number;
}

export class SearchPatients {
  public constructor(private readonly patients: PatientRepository) {}

  public async search(query: SearchPatientsQuery): Promise<PatientListItem[]> {
    return (await this.patients.search(query.toCriteria())).map(SearchPatients.toListItem);
  }

  /** Una página de la lista; una página fuera de rango devuelve la última que exista. */
  public async searchPage(query: SearchPatientsQuery, page: number): Promise<PatientListPage> {
    const criteria = query.toCriteria();
    const read = (number: number) =>
      this.patients.searchPage(criteria, PATIENTS_PER_PAGE, (number - 1) * PATIENTS_PER_PAGE);
    const wanted = Number.isSafeInteger(page) && page > 0 && page < 1_000_000 ? page : 1;
    let found = await read(wanted);
    const pages = Math.max(1, Math.ceil(found.total / PATIENTS_PER_PAGE));
    const current = Math.min(wanted, pages);
    if (current !== wanted) found = await read(current);
    return { items: found.patients.map(SearchPatients.toListItem), total: found.total, page: current, pages };
  }

  private static toListItem(this: void, patient: Patient): PatientListItem {
    return { ...patient.toPrimitives(), phoneReachableByWhatsApp: patient.hasWhatsAppReachablePhone() };
  }
}
