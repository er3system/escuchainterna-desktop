import type { MetadataRoute } from 'next';
import { PUBLIC_INDEXABLE_PATHS, PUBLIC_SITE_URL } from '@/shared/infrastructure/config/publicSiteUrl';

export default function sitemap(): MetadataRoute.Sitemap {
  return PUBLIC_INDEXABLE_PATHS.map((path) => ({
    // La portada se anuncia sin barra final, igual que su `canonical`.
    url: path === '/' ? PUBLIC_SITE_URL : `${PUBLIC_SITE_URL}${path}`,
    changeFrequency: path === '/' ? 'weekly' : 'yearly',
    priority: path === '/' ? 1 : 0.3,
  }));
}
