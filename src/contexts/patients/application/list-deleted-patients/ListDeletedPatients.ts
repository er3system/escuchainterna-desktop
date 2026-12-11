import type { DeletedPatientPrimitives } from '../../domain/DeletedPatient';
import type { PatientTrash } from '../../domain/repositories/PatientTrash';

export interface DeletedPatientListItem extends DeletedPatientPrimitives {
  /** Días que quedan para poder recuperarlo. */
  daysLeft: number;
}

/** Lo que hay en la papelera, lo más reciente primero. */
export class ListDeletedPatients {
  public constructor(private readonly trash: PatientTrash) {}

  public async list(now: Date = new Date()): Promise<DeletedPatientListItem[]> {
    return (await this.trash.list()).map((deleted) => ({
      ...deleted.toPrimitives(),
      daysLeft: deleted.daysLeft(now),
    }));
  }
}
