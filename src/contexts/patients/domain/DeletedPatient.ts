import { PatientName } from './value-objects/PatientName';
import type { PatientRecordContents } from './value-objects/patientRecordContents';

/** Días que un paciente eliminado espera en la papelera antes de borrarse del todo. */
export const PATIENT_TRASH_RETENTION_DAYS = 30;

const DAY_MS = 86_400_000;

export interface DeletedPatientPrimitives {
  patientId: string;
  fullName: string;
  deletedAt: string;
  purgeAfter: string;
  contents: PatientRecordContents;
}

/**
 * Un paciente en la papelera: ya no está en la consulta, pero todo lo suyo se conserva
 * hasta que vence el plazo o la persona lo borra definitivamente.
 */
export class DeletedPatient {
  private constructor(
    private readonly patientId: string,
    private readonly fullName: PatientName,
    private readonly deletedAt: Date,
    private readonly purgeAfter: Date,
    private readonly contents: PatientRecordContents,
  ) {}

  /** Fecha en la que vence la papelera para algo eliminado en `deletedAt`. */
  public static purgeDateFor(deletedAt: Date): Date {
    return new Date(deletedAt.getTime() + PATIENT_TRASH_RETENTION_DAYS * DAY_MS);
  }

  public static fromPrimitives(primitives: DeletedPatientPrimitives): DeletedPatient {
    return new DeletedPatient(
      primitives.patientId,
      new PatientName(primitives.fullName),
      new Date(primitives.deletedAt),
      new Date(primitives.purgeAfter),
      primitives.contents,
    );
  }

  public id(): string {
    return this.patientId;
  }

  public name(): PatientName {
    return this.fullName;
  }

  public isExpired(now: Date): boolean {
    return now.getTime() >= this.purgeAfter.getTime();
  }

  /** Días completos o empezados que quedan para recuperarlo (0 si ya venció). */
  public daysLeft(now: Date): number {
    return Math.max(0, Math.ceil((this.purgeAfter.getTime() - now.getTime()) / DAY_MS));
  }

  public toPrimitives(): DeletedPatientPrimitives {
    return {
      patientId: this.patientId,
      fullName: this.fullName.toString(),
      deletedAt: this.deletedAt.toISOString(),
      purgeAfter: this.purgeAfter.toISOString(),
      contents: this.contents,
    };
  }
}
