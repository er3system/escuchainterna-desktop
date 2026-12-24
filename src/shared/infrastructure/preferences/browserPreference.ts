/**
 * Preferencias pequeñas de pantalla (no clínicas) en una cookie de un año. El programa de PC
 * arranca cada vez en un puerto distinto: `localStorage` se separa por puerto y las perdería,
 * las cookies no. Módulo de cliente.
 */
const MAX_AGE = 31_536_000;

export function readPreference(name: string): string | null {
  const found = document.cookie.split('; ').find((entry) => entry.startsWith(`${name}=`));
  if (!found) return null;
  try {
    return decodeURIComponent(found.slice(name.length + 1));
  } catch {
    return null;
  }
}

export function writePreference(name: string, value: string): void {
  document.cookie = `${name}=${encodeURIComponent(value)}; path=/; max-age=${MAX_AGE}; samesite=lax`;
}
