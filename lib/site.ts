/**
 * The product's name, in one place.
 *
 * It was renamed once already (WhereTo to Wandertab, December 2026) and the old name had to be
 * hunted out of a wordmark, two metadata blocks and an aria-label. Anything a person reads that
 * names the product — the wordmark, page titles, meta tags, share text — takes it from here.
 */
export const SITE = {
  name: 'Wandertab',
  domain: 'wandertab.app',
  /**
   * Where the site actually answers, for canonical links, the sitemap and share images. The
   * wandertab.app domain is registered but not yet pointed at the deployment, so absolute URLs
   * use the Vercel address until it is; change this one line when the DNS is in.
   */
  url: 'https://whereto-iota.vercel.app',
  description:
    'What a weekend out of Los Angeles actually costs: travel, beds, the car and the fuel, split between the people going.',
} as const;
