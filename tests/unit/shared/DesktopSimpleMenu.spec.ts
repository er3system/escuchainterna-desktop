import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

const location = vi.hoisted(() => ({ pathname: '/inicio' }));
vi.mock('next/navigation', () => ({ usePathname: () => location.pathname }));
vi.mock('@/app/login/actions', () => ({ logoutAction: async () => undefined }));
vi.mock('@/components/NotificationsBell', () => ({ NotificationsBell: () => createElement('span', { 'data-bell': '' }) }));
vi.mock('@/components/ThemeToggle', () => ({ ThemeToggle: () => createElement('button', { type: 'button' }, 'Modo noche') }));

import { Sidebar } from '@/components/Sidebar';
import { tutorialsForEdition } from '@/app/(app)/ayuda/tutorials';
import { PALETTES } from '@/components/appearance/appearancePreferences';
import { DESKTOP_RETIRED_PALETTES, desktopSectionFor } from '@/components/appearance/sectionColors';

type SidebarProps = Parameters<typeof Sidebar>[0];

/** Textos de los enlaces de una zona del menú, en orden. */
function links(markup: string, navigation: string): string[] {
  const zone = markup.match(new RegExp(`<nav aria-label="${navigation}"[^>]*>(.*?)</nav>`, 's'))?.[1] ?? '';
  return [...zone.matchAll(/<a [^>]*>(.*?)<\/a>/gs)].map((match) => match[1].replace(/<[^>]+>/g, '').trim());
}
const render = (props: SidebarProps) => renderToStaticMarkup(createElement(Sidebar, props));

/**
 * Menú del programa de PC (docs/desktop-simple.md): pocas secciones, con nombres de uso
 * diario, y nada que dependa de internet hasta que la persona lo conecta.
 */
describe('Menú del programa de PC', () => {
  it('muestra cinco secciones de trabajo y deja Ajustes y Ayuda al pie', () => {
    const markup = render({ desktopEdition: true, role: 'psychologist' });
    expect(links(markup, 'Secciones')).toEqual(['Hoy', 'Agenda', 'Pacientes', 'Cobros', 'Biblioteca']);
    expect(links(markup, 'Ajustes y ayuda')).toEqual(['Ajustes', 'Ayuda']);
  });

  it('no ofrece mensajes, marketing, administración ni controles sueltos', () => {
    const markup = render({ desktopEdition: true, role: 'admin', isSupervisor: true });
    for (const retired of ['Mensajes', 'Marketing', 'Administración', 'Supervisión', 'Consentimientos', 'Sincronización', 'Servicios opcionales', 'Cerrar sesión', 'Apariencia', 'Modo noche', 'Ir a una sección']) {
      expect(markup).not.toContain(`>${retired}<`);
      expect(links(markup, 'Secciones')).not.toContain(retired);
    }
    expect(links(markup, 'Secciones')).toEqual(['Hoy', 'Agenda', 'Pacientes', 'Cobros', 'Biblioteca']);
  });

  it('añade «Asistente» solo cuando hay una clave personal de IA', () => {
    expect(links(render({ desktopEdition: true, aiConnected: false }), 'Secciones')).not.toContain('Asistente');
    expect(links(render({ desktopEdition: true, aiConnected: true }), 'Secciones')).toEqual(['Hoy', 'Agenda', 'Pacientes', 'Cobros', 'Biblioteca', 'Asistente']);
  });

  it('quita Cobros a quien no puede cobrar y la campana cuando no hay avisos', () => {
    expect(links(render({ desktopEdition: true, paymentsDisabled: true }), 'Secciones')).toEqual(['Hoy', 'Agenda', 'Pacientes', 'Biblioteca']);
    expect(render({ desktopEdition: true, unreadNotifications: null })).not.toContain('data-bell');
    expect(render({ desktopEdition: true, unreadNotifications: 2 })).toContain('data-bell');
  });

  it('no cambia el menú de la edición web', () => {
    const markup = render({ role: 'admin' });
    expect(links(markup, 'Secciones')).toEqual(['Inicio', 'Agenda', 'Pacientes', 'Pagos', 'Mensajes', 'Asistente IA', 'Marketing', 'Biblioteca', 'Configuración', 'Administración', 'Ayuda']);
    expect(markup).toContain('Cerrar sesión');
    expect(markup).not.toContain('aria-label="Ajustes y ayuda"');
  });
});

/**
 * Color del programa de PC (docs/desktop-simple.md, principio 5): cada sección del menú lleva
 * su color y la pantalla abierta lo comparte; las paletas que se ofrecen se distinguen entre sí.
 */
describe('Colores del programa de PC', () => {
  /** Sección de color de cada enlace del menú, en orden. */
  const sections = (markup: string) => [...markup.matchAll(/<a [^>]*data-section="([a-z]+)"/g)].map((match) => match[1]);

  it('marca cada entrada del menú con su sección', () => {
    expect(sections(render({ desktopEdition: true, aiConnected: true }))).toEqual(['hoy', 'agenda', 'pacientes', 'cobros', 'biblioteca', 'asistente', 'ajustes', 'ajustes']);
  });

  it('da un color distinto a cada sección de trabajo', () => {
    const work = ['/inicio', '/agenda', '/pacientes', '/pagos', '/biblioteca', '/asistente'].map(desktopSectionFor);
    expect(new Set(work).size).toBe(work.length);
    expect(work).not.toContain('ajustes');
    expect(work).not.toContain(undefined);
    // Ajustes y Ayuda comparten un tono discreto: no compiten con las secciones de trabajo.
    expect(desktopSectionFor('/configuracion')).toBe('ajustes');
    expect(desktopSectionFor('/ayuda')).toBe('ajustes');
    expect(desktopSectionFor('/marketing')).toBeUndefined();
  });

  it('marca la sección abierta para que la pantalla tome su color', () => {
    expect(render({ desktopEdition: true })).toMatch(/<a [^>]*aria-current="page"[^>]*data-section="hoy"[^>]*class="[^"]*ei-nav-active/);
  });

  it('ilumina la sección desde la que se abre una pantalla sin entrada propia', () => {
    const active = (pathname: string, props: SidebarProps = { desktopEdition: true }) => {
      location.pathname = pathname;
      try {
        return render(props).match(/<a [^>]*aria-current="page"[^>]*data-section="([a-z]+)"/)?.[1];
      } finally {
        location.pathname = '/inicio';
      }
    };
    expect(active('/marketing')).toBe('pacientes');
    expect(active('/mensajes')).toBe('ajustes');
    expect(active('/consentimientos')).toBe('ajustes');
    expect(active('/pacientes/abc/historia')).toBe('pacientes');
    // Con entrada propia en el menú, manda la suya.
    expect(active('/asistente', { desktopEdition: true, aiConnected: true })).toBe('asistente');
  });

  it('no colorea por secciones el menú de la edición web', () => {
    expect(render({ role: 'admin' })).not.toContain('data-section');
    location.pathname = '/marketing';
    try {
      expect(render({ role: 'admin' })).toMatch(/<a [^>]*aria-current="page"[^>]*href="\/marketing"|<a [^>]*href="\/marketing"[^>]*aria-current="page"/);
    } finally {
      location.pathname = '/inicio';
    }
  });

  it('ofrece cuatro paletas que no se confunden entre sí', () => {
    const offered = PALETTES.filter((palette) => !DESKTOP_RETIRED_PALETTES.includes(palette.id));
    expect(offered.map((palette) => palette.name)).toEqual(['Bosque', 'Océano', 'Lavanda', 'Terracota']);
    // Solo una es verde, y el segundo color de cada una es de otra familia que el principal.
    expect(new Set(offered.map((palette) => palette.contrast)).size).toBe(offered.length);
    for (const palette of offered) expect(palette.contrast).not.toBe(palette.companion);
    expect(new Set(offered.map((palette) => palette.simpleDescription)).size).toBe(offered.length);
  });
});

describe('Ayuda del programa de PC', () => {
  const text = tutorialsForEdition(true).map((tutorial) => [tutorial.title, tutorial.subtitle, ...tutorial.steps.flatMap((step) => [step.title, step.body])].join('\n')).join('\n');

  it('usa los nombres del menú y no manda a secciones retiradas', () => {
    for (const retired of ['Marketing', 'Servicios opcionales', 'Configuración ›', 'panel de Pagos', 'En Sincronización', 'Mensajes ›']) expect(text).not.toContain(retired);
    expect(text).toContain('Ajustes › Conexiones');
    // El correo a varios pacientes es una opción explicada, no una sección del menú.
    expect(text).toContain('Pacientes › ⋯ › «Correo a varios pacientes»');
  });

  it('no promete lo que necesita una página pública', () => {
    for (const promise of ['liga pública', 'liga de pago', 'liga de reservas', 'agendar contigo solos', 'envía sola']) expect(text).not.toContain(promise);
  });

  it('deja intacta la ayuda de la edición web', () => {
    const web = tutorialsForEdition(false);
    expect(web.find((tutorial) => tutorial.id === 'mensajes')?.title).toBe('Mensajes y campañas');
    expect(web.find((tutorial) => tutorial.id === 'bienvenida')?.steps[2].title).toBe('Comparte tu liga de reservas');
  });
});
