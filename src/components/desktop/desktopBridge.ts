/**
 * Puente nativo que el programa de PC expone a la consulta (`desktop/preload.cjs`).
 * Módulo de tipos: no trae código al navegador. Fuera del programa instalado
 * `window.escuchaDesktop` no existe.
 */
export interface SynchronizationStatus {
  connected: boolean;
  folder?: string;
  conflict: boolean;
  pending: boolean;
  base?: string | null;
  revisions: { id: string; createdAt: string; thisDevice: boolean }[];
}

export interface DesktopBridge {
  savePdf?: (name?: string) => Promise<{ canceled: boolean; fileName?: string }>;
  recoverLocalAccount?: (email: string) => Promise<void>;
  chooseConsentFolder?: (owner: string) => Promise<string | null>;
  driveStatus?: () => Promise<{ folders: string[] }>;
  synchronizationStatus: () => Promise<SynchronizationStatus>;
  connectSynchronization: () => Promise<SynchronizationStatus>;
  /** Crea «EscuchaInterna» dentro de la única Mi unidad detectada y la conecta. */
  connectDriveSynchronization?: () => Promise<SynchronizationStatus>;
  /** Abre en el Explorador la carpeta conectada. */
  openSynchronizationFolder?: () => Promise<void>;
  publishSynchronization: () => Promise<SynchronizationStatus>;
  receiveSynchronization: (id: string) => Promise<SynchronizationStatus>;
  disconnectSynchronization: () => Promise<SynchronizationStatus>;
}

declare global {
  interface Window {
    escuchaDesktop?: DesktopBridge;
  }
}

/** El mensaje que escribió el programa, sin el envoltorio que añade Electron al cruzar el puente. */
export function bridgeErrorMessage(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message.replace(/^Error invoking remote method '[^']+': Error: /, '') : fallback;
}
