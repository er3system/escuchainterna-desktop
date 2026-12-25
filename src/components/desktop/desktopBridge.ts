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

export type CloudProvider = 'google' | 'microsoft';
/** `mixto`: PC y nube. `nube`: la consulta se quita de la PC al cerrar. Sin conexión, solo PC. */
export type CloudMode = 'mixto' | 'nube';
export type CloudState = 'al-dia' | 'subir' | 'traer' | 'elegir' | 'sin-conexion' | 'reconectar' | 'llena' | 'actualizar' | 'error';

export interface CloudSummary {
  provider: CloudProvider;
  /** La última comprobación terminó con la copia al día. */
  saved: boolean;
}

export interface CloudStatus {
  /** Nubes registradas en este instalador. */
  available: CloudProvider[];
  connected: boolean;
  /** Esperando el permiso en el navegador. */
  connecting: boolean;
  working: boolean;
  provider?: CloudProvider;
  account?: string;
  mode?: CloudMode;
  savedAt?: string | null;
  state: CloudState;
  message: string;
  copies: { id: string; createdAt: string; thisDevice: boolean }[];
}

export interface GoogleIdentity {
  ticket: string;
  email: string;
  files: boolean;
}

export interface DesktopBridge {
  /** Desde cualquier pantalla: en qué nube está la última copia. `null` si no hay ninguna conectada. */
  cloudSummary?: () => Promise<CloudSummary | null>;
  cloudStatus?: () => Promise<CloudStatus>;
  connectCloud?: (provider: CloudProvider, mode: CloudMode) => Promise<CloudStatus>;
  cancelCloud?: () => Promise<CloudStatus>;
  reconnectCloud?: () => Promise<CloudStatus>;
  setCloudMode?: (mode: CloudMode) => Promise<CloudStatus>;
  syncCloud?: () => Promise<CloudStatus>;
  /** El identificador de una copia, o `esta-pc` para seguir con la consulta abierta. */
  chooseCloudCopy?: (id: string) => Promise<CloudStatus>;
  disconnectCloud?: () => Promise<CloudStatus>;
  showCloudCode?: () => Promise<CloudStatus>;
  savePdf?: (name?: string) => Promise<{ canceled: boolean; fileName?: string }>;
  recoverLocalAccount?: (email: string) => Promise<void>;
  chooseConsentFolder?: (owner: string) => Promise<string | null>;
  /** Este instalador puede preguntarle a Google quién es la persona. */
  googleAvailable?: () => Promise<boolean>;
  /** Abre el navegador. `ticket` va firmado para el servidor local; `files`: también dio permiso de Drive. */
  identifyWithGoogle?: (files: boolean) => Promise<GoogleIdentity>;
  cancelGoogle?: () => Promise<void>;
  /** Con la cuenta recién creada, guarda su copia en Drive con el permiso que acaba de dar. */
  saveInGoogleDrive?: () => Promise<void>;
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
