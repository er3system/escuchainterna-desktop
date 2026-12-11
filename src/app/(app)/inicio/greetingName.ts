/**
 * Nombre con que Inicio saluda: el primer nombre del perfil, saltándose los
 * tratamientos («Psic. Laura Gómez» → «Laura», no «Psic.»). Puro.
 */

const TITLES = new Set([
  'dr',
  'dra',
  'ing',
  'lcda',
  'lcdo',
  'lic',
  'licda',
  'mag',
  'mg',
  'mgtr',
  'msc',
  'mtra',
  'mtro',
  'phd',
  'prof',
  'profa',
  'ps',
  'psi',
  'psic',
  'psicol',
  'sr',
  'sra',
  'srta',
]);

export function greetingName(fullName: string): string {
  const words = fullName.trim().split(/\s+/).filter(Boolean);
  return words.find((word) => !TITLES.has(word.replace(/\.+$/, '').toLocaleLowerCase('es'))) ?? '';
}
