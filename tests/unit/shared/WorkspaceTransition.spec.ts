import { createElement, type ReactElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('next/navigation', () => ({ usePathname: () => '/consentimientos' }));

import { WorkspaceTransition } from '@/components/appearance/WorkspaceTransition';

/**
 * El contenido de la ruta llega del servidor y puede seguir diferido al hidratar. Como hijo
 * directo de un elemento del DOM provoca el error #418 de React (ver WorkspaceTransition);
 * por eso debe pasar siempre por un componente intermedio.
 */
describe('WorkspaceTransition', () => {
  const routeContent = createElement('section', null, 'Contenido de la ruta');

  it('interpone un componente entre el contenedor del DOM y el contenido de la ruta', () => {
    const container = WorkspaceTransition({ children: routeContent }) as ReactElement<{ children: ReactNode }>;
    expect(container.type).toBe('div');

    const slot = container.props.children as ReactElement<{ children: ReactNode }>;
    expect(slot).not.toBe(routeContent);
    expect(typeof slot.type).toBe('function');
    expect(slot.props.children).toBe(routeContent);
  });

  it('vuelve a montar el contenedor al cambiar de ruta sin añadir nodos al DOM', () => {
    const container = WorkspaceTransition({ children: routeContent }) as ReactElement;
    expect(container.key).toBe('/consentimientos');
    expect(renderToStaticMarkup(createElement(WorkspaceTransition, null, routeContent))).toBe(
      '<div class="ei-route-enter"><section>Contenido de la ruta</section></div>',
    );
  });

  it('con el programa en inglés, una pantalla que sigue en español lo declara', () => {
    // `/consentimientos` todavía no está traducida: el lector de pantalla debe pronunciarla en español.
    expect(renderToStaticMarkup(createElement(WorkspaceTransition, { language: 'en', children: routeContent }))).toBe(
      '<div class="ei-route-enter" lang="es"><section>Contenido de la ruta</section></div>',
    );
    expect(renderToStaticMarkup(createElement(WorkspaceTransition, { language: 'es', children: routeContent }))).toBe(
      '<div class="ei-route-enter"><section>Contenido de la ruta</section></div>',
    );
  });
});
