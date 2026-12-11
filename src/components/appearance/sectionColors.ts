/**
 * Color fijo por sección del programa de PC (docs/desktop-simple.md, principio 5): el menú
 * y la pantalla abierta comparten color, para saber dónde se está de un vistazo. Los tonos
 * viven en `globals.css` (`--sec-*`); aquí solo se decide a qué sección pertenece un destino.
 */
export type DesktopSection = 'hoy' | 'agenda' | 'pacientes' | 'cobros' | 'biblioteca' | 'asistente' | 'ajustes';

const SECTION_BY_HREF: Record<string, DesktopSection> = {
  '/inicio': 'hoy',
  '/agenda': 'agenda',
  '/pacientes': 'pacientes',
  '/pagos': 'cobros',
  '/biblioteca': 'biblioteca',
  '/asistente': 'asistente',
  '/configuracion': 'ajustes',
  '/ayuda': 'ajustes',
};

export function desktopSectionFor(href: string): DesktopSection | undefined {
  return SECTION_BY_HREF[href];
}

/** Paletas que en el programa de PC no se ofrecen: eran otros dos verdes casi iguales a Bosque. */
export const DESKTOP_RETIRED_PALETTES: readonly string[] = ['salvia', 'jardin'];
