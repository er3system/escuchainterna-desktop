'use client';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { screenLanguage } from '@/components/language/translatedScreens';
import { DEFAULT_LANGUAGE, type Language } from '@/shared/domain/language';

/**
 * El contenido de la ruta llega del servidor y puede seguir diferido cuando React hidrata
 * el contenedor: Next lo entrega así mientras termina de cargar el chunk de `(app)/error.tsx`.
 * Si ese nodo diferido es hijo DIRECTO de un elemento del DOM, el React que trae Next 15
 * reintenta el elemento con el cursor de hidratación ya dentro de él, no reconoce su propio
 * HTML (error #418) y rehace el documento entero en el navegador. Con este componente en
 * medio, el reintento recae en él, que no reclama nodos del DOM. React 19.3 ya lo corrige.
 */
function RouteContent({ children }: { children: ReactNode }) {
  return children;
}

/** `language`: idioma del programa, que el layout conoce por la petición. */
export function WorkspaceTransition({ children, language = DEFAULT_LANGUAGE }: { children: ReactNode; language?: Language }) {
  const pathname = usePathname();
  // Con el programa en inglés, una pantalla que sigue en español lo declara (`lang="es"`).
  const written = screenLanguage(pathname, language);
  return <div className="ei-route-enter" key={pathname} lang={written === language ? undefined : written}><RouteContent>{children}</RouteContent></div>;
}
