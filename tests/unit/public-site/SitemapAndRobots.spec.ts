import { describe, expect, it } from 'vitest';
import sitemap from '@/app/sitemap';
import robots from '@/app/robots';

describe('sitemap y robots del sitio público', () => {
  it('anuncia solo la portada y las páginas legales, con la dirección canónica', () => {
    expect(sitemap().map((entry) => entry.url)).toEqual([
      'https://escuchainterna.com',
      'https://escuchainterna.com/legal/privacidad',
      'https://escuchainterna.com/legal/terminos',
    ]);
  });

  it('no anuncia rutas privadas, de acceso ni de la API', () => {
    for (const { url } of sitemap()) {
      expect(url).not.toMatch(/\/(api|login|registro|recuperar|admin|pacientes|agenda)(\/|$)/);
    }
  });

  it('permite el sitio, cierra la API y apunta al sitemap', () => {
    const result = robots();
    expect(result.rules).toEqual([{ userAgent: '*', allow: '/', disallow: ['/api/'] }]);
    expect(result.sitemap).toBe('https://escuchainterna.com/sitemap.xml');
  });
});
