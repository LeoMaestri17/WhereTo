import type { MetadataRoute } from 'next';
import { DESTINATIONS } from '@/lib/trip/catalogue';
import { SITE } from '@/lib/site';

/** The board and every trip with its summary. Prices were last checked on the warm run's date. */
export default function sitemap(): MetadataRoute.Sitemap {
  const checked = new Date('2026-12-09');
  return [
    { url: SITE.url, lastModified: checked, changeFrequency: 'weekly', priority: 1 },
    ...DESTINATIONS.flatMap((d) => [
      { url: `${SITE.url}/trip/${d.slug}`, lastModified: checked, changeFrequency: 'weekly' as const, priority: 0.8 },
      { url: `${SITE.url}/trip/${d.slug}/summary`, lastModified: checked, changeFrequency: 'weekly' as const, priority: 0.5 },
    ]),
  ];
}
