import fs from 'node:fs';
import path from 'node:path';
import type { PatientFileStorage } from '@/contexts/clinical-records/domain/PatientFileStorage';
import { getPatientFileStorage } from '@/contexts/clinical-records/infrastructure/files/getPatientFileStorage';
import { LocalPatientFileStorage } from '@/contexts/clinical-records/infrastructure/files/LocalPatientFileStorage';
import type { PatientAttachmentDisposal } from '../../domain/PatientAttachmentDisposal';

function uploadsRoot(): string {
  return path.resolve(process.cwd(), process.env.UPLOADS_PATH ?? './data/uploads');
}

/** Ruta absoluta DENTRO de la carpeta de archivos, o null si se sale de ella o es la raíz. */
function insideUploads(relative: string): string | null {
  const root = uploadsRoot();
  const absolute = path.resolve(root, relative);
  return absolute.startsWith(root + path.sep) ? absolute : null;
}

/**
 * Retira del almacenamiento los adjuntos de un paciente borrado definitivamente. En el
 * almacenamiento local, además, quita su carpeta (`uploads/<paciente>/`) para que no quede
 * nada suyo en disco, ni siquiera un archivo que la base de datos ya no conociera.
 */
export class StoragePatientAttachmentDisposal implements PatientAttachmentDisposal {
  public constructor(private readonly storage: PatientFileStorage = getPatientFileStorage()) {}

  public async discard(patientId: string, storedPaths: readonly string[]): Promise<number> {
    let failed = 0;
    for (const storedPath of storedPaths) {
      try {
        await this.storage.delete(storedPath);
      } catch {
        failed += 1;
      }
    }
    if (this.storage instanceof LocalPatientFileStorage) {
      if (!this.removeLocalLeftovers(patientId, storedPaths)) failed += 1;
    }
    return failed;
  }

  private removeLocalLeftovers(patientId: string, storedPaths: readonly string[]): boolean {
    let clean = true;
    // Las carpetas que quedaron vacías (p. ej. la de un consentimiento recibido).
    for (const storedPath of storedPaths) {
      const file = insideUploads(storedPath);
      const directory = file ? path.dirname(file) : null;
      if (!directory || directory === uploadsRoot()) continue;
      try {
        if (fs.existsSync(directory) && fs.readdirSync(directory).length === 0) fs.rmdirSync(directory);
      } catch {
        /* Una carpeta vacía que no se deja quitar no contiene datos. */
      }
    }
    // La carpeta del paciente, entera. El id debe ser un único nombre de carpeta.
    if (/^[A-Za-z0-9_-]+$/.test(patientId)) {
      const directory = insideUploads(patientId);
      try {
        if (directory && fs.existsSync(directory)) fs.rmSync(directory, { recursive: true, force: true });
      } catch {
        clean = false;
      }
    }
    return clean;
  }
}
