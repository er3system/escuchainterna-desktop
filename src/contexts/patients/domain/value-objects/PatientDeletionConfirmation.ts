import { PatientDeletionNotConfirmedError } from '../errors/PatientDeletionNotConfirmedError';
import { PatientName } from './PatientName';

/**
 * El gesto deliberado que exige eliminar: escribir el nombre del paciente. Se compara como
 * se comparan los nombres (sin distinguir mayúsculas, acentos ni espacios de más), para que
 * confirme quien sabe a quién elimina y no quien acierta con el teclado.
 */
export class PatientDeletionConfirmation {
  private readonly typedName: string;

  public constructor(typedName: string) {
    this.typedName = typedName.trim().replace(/\s+/g, ' ');
  }

  public confirms(patientName: PatientName): boolean {
    if (this.typedName.length === 0) return false;
    return new PatientName(this.typedName).isEqual(patientName);
  }

  public assertConfirms(patientName: PatientName): void {
    if (!this.confirms(patientName)) throw new PatientDeletionNotConfirmedError();
  }
}
