import type { MetadataRoute } from 'next';
import { SITE } from '@/lib/site';

/** Everything public is crawlable except the pricing route, which spends a paid search per call. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: '*', allow: '/', disallow: '/api/' },
    sitemap: `${SITE.url}/sitemap.xml`,
  };
}
