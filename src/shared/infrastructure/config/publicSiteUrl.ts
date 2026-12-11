/**
 * Dirección canónica del sitio público. Es fija a propósito: el sitemap y el
 * robots.txt deben coincidir con el `canonical` de la portada aunque la app se
 * sirva también desde `www.` o desde otra URL configurada en `APP_URL`.
 */
export const PUBLIC_SITE_URL = 'https://escuchainterna.com';

/**
 * Páginas públicas que conviene que un buscador encuentre. Las rutas privadas,
 * las de acceso (`/login`, `/registro`, `/recuperar`) y las ligas con token no
 * se anuncian: no aportan nada a quien busca y varias ya llevan `noindex`.
 */
export const PUBLIC_INDEXABLE_PATHS = ['/', '/legal/privacidad', '/legal/terminos'] as const;
