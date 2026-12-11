import type { MetadataRoute } from 'next';
import { PUBLIC_SITE_URL } from '@/shared/infrastructure/config/publicSiteUrl';

export default function robots(): MetadataRoute.Robots {
  return {
    // Solo se cierra la API. Las páginas privadas redirigen al inicio de sesión
    // y las ligas con token llevan `noindex`; bloquearlas aquí impediría que el
    // buscador leyera ese `noindex`.
    rules: [{ userAgent: '*', allow: '/', disallow: ['/api/'] }],
    sitemap: `${PUBLIC_SITE_URL}/sitemap.xml`,
  };
}
