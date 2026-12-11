import type { SynchronizationStatus } from '@/components/desktop/desktopBridge';

/**
 * Pasos del recorrido de bienvenida y lo que se sabe de la copia en cada momento.
 * Módulo puro: lo comparten la pantalla y sus pruebas.
 */
export const WALKTHROUGH_STEPS = ['idioma', 'motivo', 'drive', 'carpeta', 'copia', 'cierre'] as const;
export type WalkthroughStep = (typeof WALKTHROUGH_STEPS)[number];

/**
 * Guardar la copia reinicia el servidor interno del programa y la página vuelve a cargarse
 * (en otro puerto, así que `sessionStorage` no sirve). Esta cookie de sesión recuerda en
 * qué paso retomar; se borra al leerla.
 */
export const WALKTHROUGH_STEP_COOKIE = 'ei-recorrido';

export function parseWalkthroughStep(value: string | null | undefined): WalkthroughStep | null {
  return WALKTHROUGH_STEPS.find((step) => step === value) ?? null;
}

export function stepAfter(step: WalkthroughStep): WalkthroughStep {
  return WALKTHROUGH_STEPS[Math.min(WALKTHROUGH_STEPS.indexOf(step) + 1, WALKTHROUGH_STEPS.length - 1)];
}

export function stepBefore(step: WalkthroughStep): WalkthroughStep {
  return WALKTHROUGH_STEPS[Math.max(WALKTHROUGH_STEPS.indexOf(step) - 1, 0)];
}

/** Qué encontró el programa al buscar Google Drive para escritorio en esta PC. */
export type DriveState = 'comprobando' | 'no-encontrado' | 'encontrado' | 'varias-cuentas';

export function driveState(folders: readonly string[] | null): DriveState {
  if (folders === null) return 'comprobando';
  if (folders.length === 0) return 'no-encontrado';
  return folders.length === 1 ? 'encontrado' : 'varias-cuentas';
}

/** Carpeta que el programa puede crear por la persona: solo si hay una única «Mi unidad». */
export function proposedBackupFolder(folders: readonly string[] | null): string | null {
  if (!folders || folders.length !== 1) return null;
  return `${folders[0].replace(/[\\/]+$/, '')}\\EscuchaInterna`;
}

/**
 * Estado de la copia fuera de la PC, tal como lo informa el programa:
 * - `sin-carpeta`: todavía no se conectó ninguna carpeta.
 * - `sin-copia`: hay carpeta, pero aún no se guardó ninguna copia desde esta PC.
 * - `copia-de-otra-pc`: la carpeta trae una copia que esta PC no ha recibido (o varias
 *   distintas). Guardar encima no se permite: primero hay que decidir en Sincronización.
 * - `copia-guardada`: la última copia de la carpeta es la de esta PC.
 */
export type BackupState = 'sin-carpeta' | 'sin-copia' | 'copia-de-otra-pc' | 'copia-guardada';

export function backupState(status: SynchronizationStatus | null): BackupState {
  if (!status?.connected) return 'sin-carpeta';
  if (status.conflict || status.pending) return 'copia-de-otra-pc';
  return status.base ? 'copia-guardada' : 'sin-copia';
}

/** Fecha de la copia vigente (la que esta PC ya tiene como base), si existe. */
export function savedCopyDate(status: SynchronizationStatus | null): string | null {
  if (!status?.connected || !status.base) return null;
  return status.revisions.find((revision) => revision.id === status.base)?.createdAt ?? null;
}

/** A dónde va la persona al cerrar el recorrido: a terminar sus datos o a su consulta. */
export function pathAfterWalkthrough(consultationConfigured: boolean): '/onboarding' | '/inicio' {
  return consultationConfigured ? '/inicio' : '/onboarding';
}
